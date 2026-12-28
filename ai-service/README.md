# CivicRoads inference service

The existing Windows development environment is ready. Run **npm run dev** from the repository root, or **npm run dev -w @repo/ai** for the private service alone. Open [Swagger](http://localhost:8000/docs) and [health](http://localhost:8000/health).

## Setup on another machine

Place the trusted checkpoint in ai-service/best.pt. Keep it outside version control. From ai-service, with Python 3.14 available, run on Windows

~~~powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
~~~

On Unix use .venv/bin/python. This session used a venv inheriting installed CPU Torch and Ultralytics via --system-site-packages. The pinned requirements document the tested runtime. A clean reinstall and CUDA wheels were not tested.

Optionally copy .env.example to ai-service/.env and restart. Use a single worker per model instance. Keep the server on loopback or an isolated private network. Set request size limits at the ingress to bound multipart traffic before parsing.

Run **.venv/Scripts/python.exe -m unittest discover -s tests -v** here. See [integration details](../docs/reference/AI_INTEGRATION.md) and [test evidence](../docs/testing/TESTING_REPORT.md).

Phase 3 uses the [visual rules](../docs/reference/SEVERITY_ASSESSMENT.md) and [cost configuration](../docs/reference/COST_ESTIMATION.md). Production defaults leave rates unconfigured. The demo profile is opt-in.
