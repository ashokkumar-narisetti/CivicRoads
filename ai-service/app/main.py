import os
import hmac
import asyncio
from fastapi.responses import JSONResponse
from datetime import date

from .assessment_config import Money, Settings, UnitRate
from .cost import Area, Measurements, Volume, measurement_cost
import logging
from contextlib import asynccontextmanager
from io import BytesIO
from time import perf_counter

import cv2
import numpy as np
from fastapi import Form, FastAPI, HTTPException, UploadFile, Response
from PIL import Image

from .detection import Detector, annotate
from .schemas import Health, Prediction

log = logging.getLogger("uvicorn.error")
MAX_BYTES = 5 * 1024 * 1024
FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.admitted = 0
    app.state.inference = asyncio.Lock()
    app.state.detector = None
    try:
        detector = Detector()
        # Initialize the predictor once, before readiness and the first citizen deadline.
        detector.predict(np.zeros((64, 64, 3), dtype=np.uint8), perf_counter())
        app.state.detector = detector
        log.info("Pothole checkpoint ready on %s", app.state.detector.device)
    except Exception as exc:
        log.error("Model unavailable. Verify best.pt digest and configuration (%s)", type(exc).__name__)
    yield
    app.state.detector = None


hosted = os.getenv("AI_ENV") in ("hosted", "academic-hosted")
token = os.getenv("AI_SERVICE_TOKEN", "")
if hosted and len(token) < 32:
    raise RuntimeError("Missing inference credential")
app = FastAPI(title="CivicRoads AI Service", lifespan=lifespan,
              openapi_url=None if hosted else "/openapi.json")


@app.middleware("http")
async def authenticate(request, call_next):
    if token and request.url.path not in ("/health", "/ready"):
        supplied = request.headers.get("authorization", "").encode()
        if not hmac.compare_digest(supplied, ("Bearer " + token).encode()):
            return JSONResponse({"detail": "Unauthorized"}, status_code=401)
    if request.url.path not in ("/predict", "/predict/image"):
        return await call_next(request)
    # Admission runs on the single ASGI loop, before multipart parsing or decoding.
    state = request.app.state
    busy = JSONResponse({"detail": "Model busy"}, status_code=503, headers={"Retry-After": "2"})
    if state.admitted >= 5:
        return busy
    state.admitted += 1
    try:
        try:
            await asyncio.wait_for(state.inference.acquire(), timeout=9)
        except asyncio.TimeoutError:
            return busy
        try:
            return await call_next(request)
        finally:
            state.inference.release()
    finally:
        state.admitted -= 1


@app.get("/ready")
def ready():
    loaded = getattr(app.state, "detector", None) is not None
    return JSONResponse({"ready": loaded}, status_code=200 if loaded else 503)


@app.get("/health")
def health() -> Health:
    """Check model readiness and selected compute device."""
    model = app.state.detector
    return Health(demonstrationAllowed=os.getenv("AI_ENV") in ("development", "academic-hosted"), success=model is not None, modelLoaded=model is not None,
                  device=model.device if model else None,
                  classes=list(model.model.names.values()) if model else [])


def decode(image: UploadFile):
    content = image.file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "Maximum file size is 5 MiB")
    if image.content_type not in FORMATS:
        raise HTTPException(415, "Use JPEG, PNG or WebP")
    try:
        with Image.open(BytesIO(content), formats=list(FORMATS.values())) as header:
            if header.format != FORMATS[image.content_type]:
                raise ValueError()
            if header.width * header.height > 50_000_000 or getattr(header, "n_frames", 1) != 1:
                raise ValueError()
            header.verify()
        frame = cv2.imdecode(np.frombuffer(content, np.uint8), cv2.IMREAD_COLOR)
        if frame is None:
            raise ValueError()
        return frame
    except Exception:
        raise HTTPException(400, "Invalid or unsupported image") from None


def run(image, config=None):
    start = perf_counter()
    detector = app.state.detector
    if detector is None:
        raise HTTPException(503, "Model unavailable")
    frame = decode(image)
    try:
        return frame, detector.predict(frame, start, config) if config else detector.predict(frame, start)
    except HTTPException:
        raise
    except Exception as exc:
        log.error("Inference failed (%s)", type(exc).__name__)
        raise HTTPException(500, "Inference failed") from None


@app.post("/predict")
def predict(image: UploadFile, configuration: str | None = Form(None)) -> Prediction:
    """Detect potholes in one photo. Coordinates are normalized from the top left."""
    config = None
    if isinstance(configuration, str):
        try:
            config = Settings.model_validate_json(configuration)
            if config.demonstration and os.getenv("AI_ENV") not in ("development", "academic-hosted"):
                raise ValueError()
        except ValueError:
            raise HTTPException(422, "Invalid assessment configuration")
    return run(image, config)[1]


@app.post("/predict/image", response_class=Response, responses={
    200: {"content": {"image/jpeg": {"schema": {"type": "string", "format": "binary"}}}}
})
def predict_image(image: UploadFile):
    """Return the photo with numbered boxes and confidence percentages."""
    frame, prediction = run(image)
    return Response(annotate(frame, prediction), media_type="image/jpeg",
                    headers={"Cache-Control": "no-store"})


class FieldEstimate(Measurements):
    measurement: Area | Volume
    unitRate: UnitRate
    charges: Money
    source: str
    inspected: date


@app.post("/measurement-cost")
def field_estimate(data: FieldEstimate):
    """Use the existing measurement calculator with this inspection's rate only."""
    if not 1 <= len(data.source.strip()) <= 200:
        raise HTTPException(status_code=422, detail="Rate source required")
    config = Settings(
        rateSource=data.source, rateVersion="officer-entered", effectiveDate=data.inspected,
        areaRate=data.unitRate if isinstance(data.measurement, Area) else None,
        volumeRate=data.unitRate if isinstance(data.measurement, Volume) else None,
        mobilisation=data.charges,
    )
    return measurement_cost(data.measurement, config)
