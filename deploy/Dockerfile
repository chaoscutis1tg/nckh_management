# Stage 1: Build Frontend SPA (React 19 + Vite 6 + Tailwind v4)
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Production Runtime (Node.js ESM + Express + Frontend Dist)
FROM node:22-alpine AS production
RUN apk add --no-cache tzdata
WORKDIR /app

ENV NODE_ENV=production \
    IS_DOCKER_CONTAINER=true \
    PORT=3005 \
    HOST=0.0.0.0 \
    TZ=Asia/Ho_Chi_Minh \
    SERVE_STATIC=true

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci --omit=dev

COPY backend/ ./backend/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN mkdir -p /app/backend/uploads /app/backups

EXPOSE 3005

HEALTHCHECK --interval=15s --timeout=4s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3005/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["node", "backend/scripts/supervisor.js"]
