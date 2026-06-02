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
import { AuthService } from './services/auth.service';
import { createAuthRoutes, zodErrorHandler } from './routes/auth.routes';
import { swaggerSpec } from './swagger';

const PORT = process.env.PORT || 3001;
const logger = createLogger('auth-service');

async function main() {
  const app = express();

  applySecurity(app);
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));
  app.use(express.json());

  const events = new EventPublisher(
    process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
    logger
  );
  await events.connect();

  const authService = new AuthService(logger, events);
  app.use(pagination);

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'auth-service' }));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.use('/api/auth', createAuthRoutes(authService));

  app.use(zodErrorHandler);
  app.use(errorHandler(logger));

  app.listen(PORT, () => {
    logger.info(`Auth service running on port ${PORT}`);
  });

  process.on('SIGTERM', async () => {
    await events.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}

main().catch((err) => {
  logger.error('Failed to start auth service', { error: err.message });
  process.exit(1);
});
