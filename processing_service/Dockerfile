FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV U2NET_HOME=/app/models REMBG_MODEL=u2netp OMP_NUM_THREADS=1 MALLOC_ARENA_MAX=2

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN python -c "from rembg import new_session; new_session('u2netp')"

COPY app.py .
CMD uvicorn app:app --host 0.0.0.0 --port ${PORT:-10000}