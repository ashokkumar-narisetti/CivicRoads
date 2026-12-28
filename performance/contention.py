"""Hold the first real prediction inside its critical section to test overload."""
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event
from unittest.mock import patch
from fastapi.testclient import TestClient

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, os.getenv("PROBE_DIR", str(root / "ai-service")))
os.environ["AI_MODEL_PATH"] = str(root / "ai-service/best.pt")
os.environ["CUDA_VISIBLE_DEVICES"] = ""
from app.main import app

data = (root / ".cache/roads/3.jpg").read_bytes()
entered = Event()
release = Event()


def send():
    response = client.post("/predict", files={"image": ("road.jpg", data, "image/jpeg")})
    if response.status_code == 200:
        assert response.json()["potholeCount"] == 2
    return response.status_code


with TestClient(app) as client, ThreadPoolExecutor(6) as pool:
    model = app.state.detector.model
    original = model.predict

    def slow(*args, **kwargs):
        if not entered.is_set():
            entered.set()
            release.wait(15)
        return original(*args, **kwargs)

    with patch.object(model, "predict", side_effect=slow):
        first = pool.submit(send)
        assert entered.wait(10)
        if hasattr(app.state, "admitted"):
            waiting = [pool.submit(send) for _ in range(4)]
            for _ in range(200):
                if app.state.admitted == 5:
                    break
                time.sleep(.01)
            assert app.state.admitted == 5
            overload = client.post("/predict")
            assert overload.status_code == 503 and overload.headers["retry-after"] == "2"
            assert client.get("/ready").status_code == 200
            time.sleep(5.3)
            release.set()
            print("overload", overload.status_code, "admitted", [first.result(), *[f.result() for f in waiting]])
            assert all(f.result() == 200 for f in [first, *waiting])
        else:
            start = time.monotonic()
            second = send()
            print("old waiter", second, "seconds", round(time.monotonic()-start, 2))
            release.set()
            assert first.result() == 200 and second == 503
    assert send() == 200
    print("recovered")
