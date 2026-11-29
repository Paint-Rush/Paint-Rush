FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-compile -r requirements.txt \
    && useradd --no-create-home --shell /usr/sbin/nologin --uid 10001 paintrush \
    && install -d -o paintrush -g paintrush /app/logs/matches

COPY app/ app/
COPY maps/ maps/
COPY scripts/ scripts/
USER paintrush

EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=4s --start-period=30s CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/healthz', timeout=3).close()"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
