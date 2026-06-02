import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Express } from 'express';

export function applySecurity(app: Express) {
  app.use(helmet());
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 200,
      standardHeaders: true,
      legacyHeaders: false,
      message: { message: 'Too many requests, please try again later.' },
    })
  );
}
