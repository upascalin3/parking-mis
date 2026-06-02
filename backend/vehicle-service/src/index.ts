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
import { VehicleService } from './services/vehicle.service';
import { createVehicleRoutes, zodErrorHandler } from './routes/vehicle.routes';
import { swaggerSpec } from './swagger';

const PORT = process.env.PORT || 3003;
const logger = createLogger('vehicle-service');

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

  const vehicleService = new VehicleService(logger, events);

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'vehicle-service' }));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.use('/api/vehicle', createVehicleRoutes(vehicleService));

  app.use(zodErrorHandler);
  app.use(errorHandler(logger));

  app.listen(PORT, () => {
    logger.info(`Vehicle service running on port ${PORT}`);
  });

  process.on('SIGTERM', async () => {
    await events.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}

main().catch((err) => {
  logger.error('Failed to start vehicle service', { error: err.message });
  process.exit(1);
});
