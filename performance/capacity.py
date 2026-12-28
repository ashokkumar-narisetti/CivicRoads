"""Isolated CPU service probe. No photos or API responses are persisted."""
import os
import threading
import json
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
                      cwd=Path(os.getenv("PROBE_DIR", root / "ai-service")), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                      env=dict(os.environ, AI_ENV="hosted", AI_SERVICE_TOKEN=token, CUDA_VISIBLE_DEVICES="", AI_MODEL_PATH=str(root/"ai-service/best.pt"))) as proc:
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

            photos = [photo, (root / "frontend/public/hero-bg.jpg").read_bytes()]
            predictions = {}
            def predict(i):
                barrier.wait()
                t = time.monotonic()
                try:
                    r = client.post("/predict", files={"image": ("test.jpg", photos[i % 2], "image/jpeg")},
                                    headers={"Authorization": "Bearer "+token}, timeout=30)
                except httpx.TimeoutException:
                    return "timeout", 30000
                elapsed = round((time.monotonic()-t)*1000)
                if r.status_code == 200:
                    data = r.json()
                    signature = [data[k] for k in ("imageWidth", "imageHeight", "detections", "potholeCount")]
                    assert predictions.setdefault(i % 2, signature) == signature
                return r.status_code, elapsed

            for n in [1, 2, 3, 5]:
                barrier = threading.Barrier(n)
                cpu = sum(mem.cpu_times()[:2])
                t = time.monotonic()
                rss = []
                with ThreadPoolExecutor(n) as pool:
                    tasks = [pool.submit(predict, i) for i in range(n)]
                    while not all(f.done() for f in tasks):
                        rss.append(mem.memory_info().rss)
                        time.sleep(.02)
                    results = [f.result() for f in tasks]
                usage = (sum(mem.cpu_times()[:2])-cpu)/(time.monotonic()-t)
                print(json.dumps(dict(n=n, status_ms=results, peak_MiB=round(max(rss)/2**20,1),
                                      cores=round(usage,2), processes=len(mem.children())+1)), flush=True)
            print("peak MiB", mem.memory_info().peak_wset//2**20)
    finally:
        if proc.poll() is None:
            for child in psutil.Process(proc.pid).children(recursive=True):
                child.terminate()
            proc.terminate()
