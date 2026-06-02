import { Router, Request, Response, NextFunction } from 'express';
import { VehicleService } from '../services/vehicle.service';
import { entrySchema, exitSchema } from '../validations/vehicle.validation';
import { authenticate, authorize, paginatedResponse } from '@parking/shared';
import { ZodError } from 'zod';

export function createVehicleRoutes(vehicleService: VehicleService): Router {
  const router = Router();

  router.post('/entry', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { plateNumber, parkingCode } = entrySchema.parse(req.body);
      const result = await vehicleService.registerEntry(plateNumber, parkingCode);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.post('/exit', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { ticketNumber, carEntryId } = exitSchema.parse(req.body);
      const result = await vehicleService.registerExit(ticketNumber, carEntryId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip } = req.pagination!;
      const status = req.query.status as string | undefined;
      const { entries, total } = await vehicleService.findAll(page, limit, skip, status);
      res.json(paginatedResponse(entries, total, page, limit));
    } catch (error) {
      next(error);
    }
  });

  router.get('/stats/today', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const stats = await vehicleService.getTodayStats();
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });

  router.get('/recent', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = parseInt(String(req.query.limit || '10'), 10);
      const entries = await vehicleService.getRecentEntries(limit);
      res.json(entries);
    } catch (error) {
      next(error);
    }
  });

  router.get('/tickets/recent', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = parseInt(String(req.query.limit || '20'), 10);
      const tickets = await vehicleService.getRecentTickets(limit);
      res.json(tickets);
    } catch (error) {
      next(error);
    }
  });

  router.get('/bills/recent', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = parseInt(String(req.query.limit || '20'), 10);
      const bills = await vehicleService.getRecentBills(limit);
      res.json(bills);
    } catch (error) {
      next(error);
    }
  });

  router.get('/today/summary', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await vehicleService.getTodayTicketsAndBills();
      res.json(summary);
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/tickets',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { page, limit, skip } = req.pagination!;
        const { tickets, total } = await vehicleService.listTickets(page, limit, skip);
        res.json(paginatedResponse(tickets, total, page, limit));
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/bills',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { page, limit, skip } = req.pagination!;
        const { bills, total } = await vehicleService.listBills(page, limit, skip);
        res.json(paginatedResponse(bills, total, page, limit));
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/internal/entries', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.headers['x-internal-key'] !== process.env.INTERNAL_SERVICE_KEY) {
        return res.status(403).json({ message: 'Forbidden.' });
      }
      const entries = await vehicleService.findAllForReports();
      res.json(entries);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export function zodErrorHandler(error: Error, _req: Request, res: Response, next: NextFunction) {
  if (error instanceof ZodError) {
    const message = error.errors[0]?.message || 'Validation failed.';
    return res.status(400).json({ message });
  }
  next(error);
}
