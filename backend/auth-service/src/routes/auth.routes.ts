import { Router, Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import { signupSchema, loginSchema, refreshSchema, updateUserSchema } from '../validations/auth.validation';
import { authenticate, authorize, paginatedResponse } from '@parking/shared';
import { ZodError } from 'zod';

export function createAuthRoutes(authService: AuthService): Router {
  const router = Router();

  router.post('/signup', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = signupSchema.parse(req.body);
      const result = await authService.signup(data);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = loginSchema.parse(req.body);
      const result = await authService.login(email, password);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { refreshToken } = refreshSchema.parse(req.body);
      const tokens = await authService.refresh(refreshToken);
      res.json(tokens);
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/users',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { page, limit, skip } = req.pagination!;
        const { users, total } = await authService.getUsers(page, limit, skip);
        res.json(paginatedResponse(users, total, page, limit));
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/users/:id',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        const user = await authService.getUserById(id);
        res.json(user);
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/users/:id',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        const data = updateUserSchema.parse(req.body);
        const user = await authService.updateUser(id, data);
        res.json(user);
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete(
    '/users/:id',
    authenticate,
    authorize('ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        await authService.deleteUser(id);
        res.status(204).send();
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await authService.getUserById(req.user!.userId);
      res.json(user);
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
