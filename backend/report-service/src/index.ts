import './loadEnv';
import express from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import {
  createLogger,
  errorHandler,
  applySecurity,
  pagination,
} from '@parking/shared';
import { ReportService } from './services/report.service';
import { createReportRoutes, zodErrorHandler } from './routes/report.routes';
import { swaggerSpec } from './swagger';

const PORT = process.env.PORT || 3004;
const logger = createLogger('report-service');

async function main() {
  const app = express();

  applySecurity(app);
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));
  app.use(express.json());
  app.use(pagination);

  const reportService = new ReportService(logger);

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'report-service' }));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.use('/api/report', createReportRoutes(reportService));

  app.use(zodErrorHandler);
  app.use(errorHandler(logger));

  app.listen(PORT, () => {
    logger.info(`Report service running on port ${PORT}`);
  });
}

main().catch((err) => {
  logger.error('Failed to start report service', { error: err.message });
  process.exit(1);
});
