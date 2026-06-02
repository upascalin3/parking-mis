import './loadEnv';
import express from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import {
  createLogger,
  errorHandler,
  applySecurity,
  pagination,
  EventPublisher,
} from '@parking/shared';
import { prisma } from './lib/prisma';
import { ParkingService } from './services/parking.service';
import { createParkingRoutes, zodErrorHandler } from './routes/parking.routes';
import { swaggerSpec } from './swagger';

const PORT = process.env.PORT || 3002;
const logger = createLogger('parking-service');

async function main() {
  const app = express();

  applySecurity(app);
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));
  app.use(express.json());
  app.use(pagination);

  const events = new EventPublisher(
    process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
    logger
  );
  await events.connect();

  const parkingService = new ParkingService(logger, events);

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'parking-service' }));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.use('/api/parking', createParkingRoutes(parkingService));

  app.use(zodErrorHandler);
  app.use(errorHandler(logger));

  app.listen(PORT, () => {
    logger.info(`Parking service running on port ${PORT}`);
  });

  process.on('SIGTERM', async () => {
    await events.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}

main().catch((err) => {
  logger.error('Failed to start parking service', { error: err.message });
  process.exit(1);
});
