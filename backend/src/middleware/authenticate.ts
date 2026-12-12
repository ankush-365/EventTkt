import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../errors';
import { verifyToken } from '../services/authService';

/** Requires a valid "Authorization: Bearer <jwt>" header and puts the caller on req.user. */
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Authentication required');
  req.user = verifyToken(header.slice('Bearer '.length).trim());
  next();
}
