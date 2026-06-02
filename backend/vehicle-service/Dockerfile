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
COPY backend/vehicle-service/package*.json ./
RUN npm ci
COPY backend/vehicle-service/tsconfig.json ./
COPY backend/vehicle-service/prisma ./prisma
COPY backend/vehicle-service/src ./src
RUN npx prisma generate && npm run build

FROM node:22-alpine
WORKDIR /app
COPY backend/vehicle-service/package*.json ./
RUN npm ci --omit=dev && npm install prisma --save-dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY backend/vehicle-service/prisma ./prisma
RUN mkdir -p logs
EXPOSE 3003
CMD ["sh", "-c", "npx prisma db push; node dist/index.js"]
