import { Router, Request, Response, NextFunction } from 'express';
import { ReportService } from '../services/report.service';
import { reportFilterSchema } from '../validations/report.validation';
import { authenticate, authorize } from '@parking/shared';
import { ZodError } from 'zod';

function extractToken(req: Request): string {
  return req.headers.authorization?.split(' ')[1] || '';
}

export function createReportRoutes(reportService: ReportService): Router {
  const router = Router();

  router.get(
    '/entries',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const filters = reportFilterSchema.parse(req.query);
        const report = await reportService.getEnteredCarsReport(filters);
        res.json({ data: report, total: report.length });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/exits',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const filters = reportFilterSchema.parse(req.query);
        const report = await reportService.getOutgoingCarsReport(filters);
        res.json(report);
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/dashboard', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const stats = await reportService.getDashboardStats(extractToken(req));
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/analytics',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const analytics = await reportService.getRevenueAnalytics();
        res.json(analytics);
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

export function zodErrorHandler(error: Error, _req: Request, res: Response, next: NextFunction) {
  if (error instanceof ZodError) {
    const message = error.errors[0]?.message || 'Validation failed.';
    return res.status(400).json({ message });
  }
  next(error);
}
