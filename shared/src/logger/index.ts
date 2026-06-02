import winston from 'winston';

const { combine, timestamp, printf, colorize, errors } = winston.format;

const logFormat = printf(({ level, message, timestamp, stack, service }) => {
  const svc = service ? `[${service}] ` : '';
  return `${timestamp} ${level}: ${svc}${stack || message}`;
});

export function createLogger(serviceName: string) {
  return winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: combine(
      errors({ stack: true }),
      timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      winston.format((info) => {
        info.service = serviceName;
        return info;
      })(),
      logFormat
    ),
    transports: [
      new winston.transports.Console({
        format: combine(colorize(), logFormat),
      }),
      new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
      new winston.transports.File({ filename: 'logs/combined.log' }),
    ],
  });
}

export type Logger = ReturnType<typeof createLogger>;
