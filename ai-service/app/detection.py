import hashlib
import os
import threading
from pathlib import Path
from time import perf_counter

import cv2
import torch
from dotenv import load_dotenv
from fastapi import HTTPException

from .schemas import Prediction
from .assessment_config import load_settings
from .geometry import geometry
from .severity import assess
from .cost import category_cost

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
os.environ["YOLO_OFFLINE"] = "true"
os.environ["YOLO_AUTOINSTALL"] = "false"
DIGEST = "c274dcbf5966bf322920796faf17f6ad4bbb80bbc000613eac3a382f372d6d8d"


class Detector:
    def __init__(self):
        path = Path(os.getenv("AI_MODEL_PATH") or ROOT / "best.pt")
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
            raise ValueError("Trusted checkpoint missing or changed")
        from ultralytics import YOLO

        self.config = load_settings()
        self.size = int(os.getenv("AI_IMAGE_SIZE", "640"))
        if not 32 <= self.size <= 2048 or self.size % 32:
            raise ValueError("Invalid inference configuration")
        self.lock = threading.Lock()
        self.device = "cuda:0" if torch.cuda.is_available() else "cpu"
        self.model = YOLO(str(path))
        if self.model.names != {0: "pothole"} or self.model.task != "detect":
            raise ValueError("Unexpected checkpoint metadata")
        self.model.to(self.device)

    def predict(self, image, started, config=None):
        config = config or self.config
        h, w = image.shape[:2]
        if not self.lock.acquire(timeout=5):
            raise HTTPException(503, "Model busy")
        try:
            start = perf_counter()
            with torch.inference_mode():
                result = self.model.predict(image, device=self.device, conf=config.confidence,
                                            imgsz=self.size, verbose=False)[0]
                boxes = result.boxes.xyxyn.cpu().tolist()
                scores = result.boxes.conf.cpu().tolist()
            elapsed = (perf_counter() - start) * 1000
        finally:
            self.lock.release()

        geometries = [geometry(i, coords, score, w, h)
                      for i, (coords, score) in enumerate(zip(boxes, scores, strict=True), 1)]
        detections, assessment = assess(geometries, config)
        cost = category_cost(detections, config)
        return Prediction(
            assessment=assessment, repairCost=cost,
            modelVersion="YOLO11n-" + DIGEST[:12], imageWidth=w, imageHeight=h,
            potholeDetected=bool(detections), potholeCount=len(detections),
            detections=detections, inferenceTimeMs=elapsed,
            processingTimeMs=(perf_counter()-started)*1000,
        )


def annotate(image, prediction):
    h, w = image.shape[:2]
    colors = {"LOW": (55, 180, 30), "MODERATE": (0, 145, 255), "SEVERE": (30, 30, 232)}
    labels = []
    for d in prediction.detections:
        b = d.boundingBox
        x, y = int(b.x1*w), int(b.y1*h)
        right, bottom = int(b.x2*w), int(b.y2*h)
        color = colors[d.severity]
        cv2.rectangle(image, (x, y), (right, bottom), color, 3)
        text = f"Pothole {d.id} | {d.confidence:.0%} | {d.severity} | {d.relativeAreaPercentage:.2f}%"
        font = cv2.FONT_HERSHEY_SIMPLEX
        scale = min(0.65, max(0.25, (w-16)/cv2.getTextSize(text, font, 1, 1)[0][0]))
        (tw, th), baseline = cv2.getTextSize(text, font, scale, 1)
        tw, th = tw+12, th+baseline+10
        left = max(0, min(x, w-tw))
        positions = [y-th, bottom, y, *range(0, h-th+1, th)]
        top = next((t for t in positions if 0 <= t <= h-th and all(
            t+th <= a or t >= btm or left+tw <= l or left >= r
            for l, a, r, btm in labels)), max(0, min(y, h-th)))
        labels.append((left, top, left+tw, top+th))
        cv2.rectangle(image, (left, top), (left+tw, top+th), (30, 30, 30), -1)
        cv2.rectangle(image, (left, top), (left+3, top+th), color, -1)
        cv2.putText(image, text, (left+7, top+th-baseline-5), font, scale,
                    (255, 255, 255), 1, cv2.LINE_AA)
    return cv2.imencode(".jpg", image)[1].tobytes()
