FROM python:3.12-slim-bookworm AS geography
COPY backend/maps /maps
RUN python /maps/build.py /tmp/wards.zip /boundaries

FROM node:22-bookworm-slim AS build
WORKDIR /web
COPY web/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng && rm -rf /var/lib/apt/lists/*
WORKDIR /service
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 REQUIRE_POSTGRES=1
COPY requirements.txt ./
COPY backend/requirements.txt ./backend/
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./backend/app
COPY backend/templates ./backend/templates
COPY backend/fonts ./backend/fonts
COPY --from=geography /boundaries ./backend/boundaries
COPY --from=build /web/dist ./web/dist
USER 10001:10001
CMD ["sh","-c","exec python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT:-10000} --no-access-log"]
