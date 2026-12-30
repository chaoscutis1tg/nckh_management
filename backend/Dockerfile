FROM node:22-alpine

RUN apk add --no-cache tzdata

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
RUN mkdir -p /app/uploads /app/backups

ENV NODE_ENV=production
ENV PORT=5000
ENV TZ=Asia/Ho_Chi_Minh

EXPOSE 5000

CMD ["node", "src/server.js"]
