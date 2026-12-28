"""Time a local image. Never write model outputs or image content."""
import json
import sys
from io import BytesIO
from pathlib import Path
from time import perf_counter

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'ai-service'))
from app import detection, main
from fastapi import UploadFile
from starlette.datastructures import Headers

photo = (root / '.cache/roads/3.jpg').read_bytes()
t = perf_counter()
model = detection.Detector()
stats = {'load_ms': (perf_counter()-t)*1000, 'runs': []}

def timed(fn, key):
    def wrap(*args, **kwargs):
        t = perf_counter()
        value = fn(*args, **kwargs)
        row[key] = (perf_counter()-t)*1000
        return value
    return wrap

detection.assess = timed(detection.assess, 'severity')
detection.category_cost = timed(detection.category_cost, 'cost')
for i in range(6):
    row = {}
    image = UploadFile(BytesIO(photo), headers=Headers({'content-type':'image/jpeg'}))
    start = perf_counter()
    frame = timed(main.decode, 'decode')(image)
    prediction = model.predict(frame, start)
    row.update(model.model.predictor.results[0].speed)
    row['total'] = prediction.processingTimeMs
    stats['runs'].append(row)
(root/'performance/inference.json').write_text(json.dumps(stats, indent=2))
print('Profiled', len(stats['runs']), 'inferences')
