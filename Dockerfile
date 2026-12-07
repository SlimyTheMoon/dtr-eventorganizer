# Stage 1: build the React web UI.
FROM docker.io/library/node:22-alpine AS web
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build   # writes to /build/app/web/static

# Stage 2: one Python image for both the bot and the web API; compose picks the command.
FROM docker.io/library/python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /srv

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app
COPY --from=web /build/app/web/static ./app/web/static

RUN useradd --uid 10001 --no-create-home dtr && mkdir -p /data/media && chown -R dtr /data
USER dtr

CMD ["uvicorn", "app.web.main:app", "--host", "0.0.0.0", "--port", "8000"]
