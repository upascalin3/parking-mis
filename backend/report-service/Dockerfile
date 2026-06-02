FROM node:22-alpine AS shared-builder
WORKDIR /shared
COPY shared/package*.json ./
RUN npm ci
COPY shared/tsconfig.json ./
COPY shared/src ./src
RUN npm run build

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=shared-builder /shared /shared
COPY backend/report-service/package*.json ./
RUN npm ci
COPY backend/report-service/tsconfig.json ./
COPY backend/report-service/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY backend/report-service/package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
RUN mkdir -p logs
EXPOSE 3004
CMD ["node", "dist/index.js"]
