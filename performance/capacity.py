"""Isolated CPU service probe. No photos or API responses are persisted."""
import os
import secrets
import sys
import time
import subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import httpx
import psutil

root = Path(__file__).resolve().parents[1]
photo = (root / ".cache/roads/3.jpg").read_bytes()
token = secrets.token_hex(32)
url = "http://127.0.0.1:18083"
start = time.monotonic()
with subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", "18083"],
                      cwd=root / "ai-service", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                      env=dict(os.environ, AI_ENV="hosted", AI_SERVICE_TOKEN=token, CUDA_VISIBLE_DEVICES="")) as proc:
    try:
        mem = psutil.Process(proc.pid)
        with httpx.Client(base_url=url, timeout=60, trust_env=False) as client:
            for _ in range(300):
                if proc.poll() is not None:
                    raise RuntimeError("Startup failed")
                try:
                    if client.get("/ready").status_code == 200:
                        break
                except httpx.ConnectError:
                    pass
                time.sleep(.25)
            else:
                raise RuntimeError("Readiness timeout")
            mem = max([mem, *mem.children(recursive=True)], key=lambda p: p.memory_info().rss)
            print("ready seconds", round(time.monotonic()-start, 2), "idle MiB", mem.memory_info().rss//2**20)
            assert client.post("/predict").status_code == 401
            assert client.get("/health").json()["modelLoaded"]

            def predict(_):
                t = time.monotonic()
                r = client.post("/predict", files={"image": ("road.jpg", photo, "image/jpeg")},
                                headers={"Authorization": "Bearer "+token})
                return r.status_code, round((time.monotonic()-t)*1000)

            print("sequential", [predict(i) for i in range(4)])
            with ThreadPoolExecutor(2) as pool:
                print("pair", list(pool.map(predict, range(2))))
            print("peak MiB", mem.memory_info().peak_wset//2**20)
    finally:
        if proc.poll() is None:
            for child in psutil.Process(proc.pid).children(recursive=True):
                child.terminate()
            proc.terminate()
