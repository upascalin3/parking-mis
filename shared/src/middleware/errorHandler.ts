import { Request, Response, NextFunction } from 'express';
import { Logger } from '../logger';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorHandler(logger: Logger) {
  return (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ message: err.message });
    }

    logger.error('System error', { error: err.message, stack: err.stack });
    return res.status(500).json({ message: 'Internal server error.' });
  };
}
