FROM python:3.11-slim

WORKDIR /app

# Create non-root runtime user
RUN useradd --create-home --shell /bin/bash sentinel

COPY deployment/requirements.txt ./deployment/requirements.txt
RUN pip install --no-cache-dir -r deployment/requirements.txt

COPY configs ./configs
COPY training ./training
COPY deployment ./deployment

ENV SENTINEL_LOG_RAW_MESSAGES=false
ENV SENTINEL_ENABLE_DOCS=false
ENV PORT=8000

RUN chown -R sentinel:sentinel /app
USER sentinel

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"

CMD ["uvicorn", "deployment.app:app", "--host", "0.0.0.0", "--port", "8000"]
