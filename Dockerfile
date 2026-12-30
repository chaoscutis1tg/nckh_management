# Stage 1: Build Frontend SPA (React 19 + Vite 6 + Tailwind v4)
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Production Runtime (Node.js ESM + Express + Frontend Dist)
FROM node:22-alpine AS production
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3005 \
    HOST=0.0.0.0 \
    SERVE_STATIC=true

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci --omit=dev

COPY backend/ ./backend/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN mkdir -p /app/backend/uploads /app/backups

EXPOSE 3005

CMD ["node", "backend/src/server.js"]
