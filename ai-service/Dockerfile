FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 AI_ENV=hosted AI_MODEL_PATH=/run/secrets/best.pt YOLO_CONFIG_DIR=/tmp/ultralytics OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.9.1 torchvision==0.24.1 && pip install --no-cache-dir -r requirements.txt
COPY app app
COPY demo.json .
USER 10001
EXPOSE 8000
CMD ["sh","-c","exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --limit-concurrency 16 --no-access-log"]
