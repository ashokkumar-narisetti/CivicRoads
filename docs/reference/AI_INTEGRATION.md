# YOLO11 integration

The Express API validates and re-encodes one image, uploads it to Cloudinary and commits the complaint and initial history before requesting inference. The server sends multipart image bytes to FastAPI. No external image URLs are fetched. Tracking returns the count and a limited assessment summary after matching the tracking ID.

## Trusted checkpoint

Only ai-service/best.pt is loaded. The service checks SHA-256 before deserialization, disables Ultralytics downloads and automatic installation, checks the task and class mapping and keeps one model per process. Unexpected checkpoints leave the service unready. The supplied digest is c274dcbf5966bf322920796faf17f6ad4bbb80bbc000613eac3a382f372d6d8d.

The loaded model is YOLO11n, detect, class 0 pothole. Summary reported 182 layers, 2,604,883 parameters and 6.5 GFLOPs. Checkpoint metadata reports Ultralytics 8.4.189, 2026-10-26T14:16:08.084749+00:00, starting weights yolo11n.pt, configured epochs 100, stored epoch field 46, image size 640, batch 8, seed 0, deterministic true and optimizer AdamW. The configured epoch count does not establish how many epochs ran.

| Stored training validation field | Value |
| --- | ---: |
| Precision (B) | 0.84968 |
| Recall (B) | 0.80339 |
| mAP50 (B) | 0.886 |
| mAP50-95 (B) | 0.55606 |
| Box loss | 1.36919 |
| Classification loss | 0.89728 |
| DFL loss | 1.22925 |
| Fitness | 0.55606 |

These are checkpoint fields. No independent dataset evaluation was run.

## Runtime

The AI environment defaults to AI_CONFIDENCE=0.25 and AI_IMAGE_SIZE=640. Confidence must be in (0,1] and size a multiple of 32 from 32 to 2048. CUDA is selected when available. This machine used CPU. A lock serializes predictions with a five-second queue timeout. Health reports readiness even when initialization fails.

Express uses ML_SERVICE_URL (local /predict endpoint) and ML_TIMEOUT_MS (default 12000, range 50 to 30000). It validates coordinates, confidences, dimensions, count and area consistency before writing. No redirects or automatic replays. Resubmit the exact same file and details to recover a failed or pending prediction. A conditional database claim prevents concurrent work and reclaims processing after two minutes without updates. Completed predictions are reused. There is no background worker. A database outage after complaint commit can leave inference pending until retry.

Each normalized box uses top-left x1,y1 and bottom-right x2,y2. Multiply normalized width and height by image dimensions for pixel lengths. Multiply those lengths for area in square pixels, or multiply normalized differences by 100 for percent coverage. Boxes are never summed. Timing covers model prediction and box extraction, with total processing also including image decoding, queueing and geometry. Network and annotation encoding are excluded.

Confidence describes model output. It cannot establish physical severity, area, depth or cost. See [visual assessment](SEVERITY_ASSESSMENT.md) and [repair pricing](COST_ESTIMATION.md).

## Phase 3

After YOLO filtering, geometry.py validates corners and calculates original-image geometry. severity.py assigns per-box categories and review flags, calculates the highest individual category and uses the union of rectangles for combined coverage. cost.py uses decimal arithmetic and an explicitly selected configuration. The existing FastAPI response has added fields. No additional weights or training were used.

OpenCV draws green, orange and red outlines and places confidence, coverage and category labels near each box. The officer component overlays the same normalized coordinates on the original image stored by the application. It can toggle the overlay without resubmitting an image or recomputing historical prices. The public result remains a summary.

## Local academic verification, 27 December 2026

The preserved checkpoint loaded with one pothole class. The sample image produced two detections and a moderate preliminary assessment. The CPU endpoint in demo mode uses port 8091 and demo.json. No held-out labels, training results.csv or args.yaml were available. Confidence is per detection. Precision, recall, epochs, seed and mAP remain unverified. Two synthetic Cloudinary transfers and deletion of those assets were verified independently of the local media adapter.
