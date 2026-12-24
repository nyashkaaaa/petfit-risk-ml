# PetFit serving layer: FastAPI + the trained model + the React website, in one container.
#   docker build -t petfit .
#   docker run -p 8000:8000 petfit        then open http://localhost:8000

# 1) build the website (React + Vite)
FROM node:20-alpine AS web
WORKDIR /web
COPY app/web/package.json app/web/package-lock.json ./
RUN npm ci
COPY app/web/ ./
RUN npm run build

# 2) the API with the model
FROM python:3.12-slim
WORKDIR /petfit
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements-api.txt .
RUN pip install --no-cache-dir -r requirements-api.txt
COPY app/ app/
COPY --from=web /web/dist app/web/dist
COPY models/best_rf_xgb.joblib models/
COPY data/processed/ data/processed/
EXPOSE 8000
# Hosting services (Render) pass their own port in $PORT; locally it is 8000.
HEALTHCHECK CMD python -c "import os, urllib.request; urllib.request.urlopen('http://localhost:' + os.environ.get('PORT', '8000') + '/api/health')"
CMD ["sh", "-c", "exec uvicorn app.api:app --host 0.0.0.0 --port ${PORT:-8000}"]
