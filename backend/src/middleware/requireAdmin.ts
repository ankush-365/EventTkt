import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors';

/** Must run after `authenticate`. Lets only ADMIN users through. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new UnauthorizedError();
  if (req.user.role !== 'ADMIN') throw new ForbiddenError('Admin access required');
  next();
}
