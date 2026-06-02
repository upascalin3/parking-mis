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
COPY backend/parking-service/package*.json ./
RUN npm ci
COPY backend/parking-service/tsconfig.json ./
COPY backend/parking-service/prisma ./prisma
COPY backend/parking-service/src ./src
RUN npx prisma generate && npm run build

FROM node:22-alpine
WORKDIR /app
COPY backend/parking-service/package*.json ./
RUN npm ci --omit=dev && npm install prisma tsx --save-dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY backend/parking-service/prisma ./prisma
RUN mkdir -p logs
EXPOSE 3002
CMD ["sh", "-c", "npx prisma db push && npx tsx prisma/seed.ts; node dist/index.js"]
