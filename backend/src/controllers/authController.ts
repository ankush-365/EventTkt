import type { Request, Response } from 'express';
import { parseInput } from '../schemas/common';
import { loginSchema, registerSchema } from '../schemas/authSchemas';
import * as authService from '../services/authService';

export async function register(req: Request, res: Response) {
  const input = parseInput(registerSchema, req.body);
  res.status(201).json(await authService.register(input));
}

export async function login(req: Request, res: Response) {
  const input = parseInput(loginSchema, req.body);
  res.json(await authService.login(input));
}
