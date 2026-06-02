import { Router, Request, Response, NextFunction } from 'express';
import { ParkingService } from '../services/parking.service';
import { createParkingSchema, updateParkingSchema } from '../validations/parking.validation';
import { authenticate, authorize, paginatedResponse } from '@parking/shared';
import { ZodError } from 'zod';

export function createParkingRoutes(parkingService: ParkingService): Router {
  const router = Router();

  router.post(
    '/',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = createParkingSchema.parse(req.body);
        const parking = await parkingService.create(data);
        res.status(201).json(parking);
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip } = req.pagination!;
      const { parkings, total } = await parkingService.findAll(page, limit, skip);
      res.json(paginatedResponse(parkings, total, page, limit));
    } catch (error) {
      next(error);
    }
  });

  router.get('/summary', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await parkingService.getSummary();
      res.json(summary);
    } catch (error) {
      next(error);
    }
  });

  router.get('/internal/summary', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.headers['x-internal-key'] !== process.env.INTERNAL_SERVICE_KEY) {
        return res.status(403).json({ message: 'Forbidden.' });
      }
      const summary = await parkingService.getSummary();
      res.json(summary);
    } catch (error) {
      next(error);
    }
  });

  router.get('/internal/list', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.headers['x-internal-key'] !== process.env.INTERNAL_SERVICE_KEY) {
        return res.status(403).json({ message: 'Forbidden.' });
      }
      const { page, limit, skip } = req.pagination!;
      const { parkings, total } = await parkingService.findAll(page, limit, skip);
      res.json({ data: parkings, total });
    } catch (error) {
      next(error);
    }
  });

  router.get('/code/:code', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parking = await parkingService.findByCode(String(req.params.code));
      res.json(parking);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parking = await parkingService.findById(String(req.params.id));
      res.json(parking);
    } catch (error) {
      next(error);
    }
  });

  router.put(
    '/:id',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = updateParkingSchema.parse(req.body);
        const parking = await parkingService.update(String(req.params.id), data);
        res.json(parking);
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete(
    '/:id',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        await parkingService.delete(String(req.params.id));
        res.status(204).send();
      } catch (error) {
        next(error);
      }
    }
  );

  router.post('/internal/decrement/:code', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const internalKey = req.headers['x-internal-key'];
      if (internalKey !== process.env.INTERNAL_SERVICE_KEY) {
        return res.status(403).json({ message: 'Forbidden.' });
      }
      const parking = await parkingService.decrementSpace(String(req.params.code));
      res.json(parking);
    } catch (error) {
      next(error);
    }
  });

  router.post('/internal/increment/:code', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const internalKey = req.headers['x-internal-key'];
      if (internalKey !== process.env.INTERNAL_SERVICE_KEY) {
        return res.status(403).json({ message: 'Forbidden.' });
      }
      const parking = await parkingService.incrementSpace(String(req.params.code));
      res.json(parking);
    } catch (error) {
      next(error);
    }
  });

  router.get('/internal/code/:code', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const internalKey = req.headers['x-internal-key'];
      if (internalKey !== process.env.INTERNAL_SERVICE_KEY) {
        return res.status(403).json({ message: 'Forbidden.' });
      }
      const parking = await parkingService.findByCode(String(req.params.code));
      res.json(parking);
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
