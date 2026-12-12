import { Router } from 'express';
import * as auth from '../controllers/authController';

export const authRoutes = Router();

authRoutes.post('/register', auth.register);
authRoutes.post('/login', auth.login);
