import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Role, User } from '@prisma/client';
import { prisma } from '../db';
import { config } from '../config';
import { ConflictError, UnauthorizedError } from '../errors';
import type { LoginInput, RegisterInput } from '../schemas/authSchemas';
import { toUserDto } from '../utils/dto';

export interface AuthUser {
  id: string;
  role: Role;
}

interface TokenPayload {
  sub: string;
  role: Role;
}

export function signToken(user: Pick<User, 'id' | 'role'>): string {
  const payload: TokenPayload = { sub: user.id, role: user.role };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn } as jwt.SignOptions);
}

/** Verifies a JWT and returns the user it identifies. Throws 401 for anything invalid or expired. */
export function verifyToken(token: string): AuthUser {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as Partial<TokenPayload>;
    if (!payload.sub || !payload.role) throw new Error('malformed payload');
    return { id: payload.sub, role: payload.role };
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }
}

const authResponse = (user: User) => ({ token: signToken(user), user: toUserDto(user) });

/** Creates a regular USER account. Admins are only created by the seed script. */
export async function register(input: RegisterInput) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new ConflictError('An account with this email already exists');

  const passwordHash = await bcrypt.hash(input.password, config.bcryptRounds);
  const user = await prisma.user.create({
    data: { name: input.name, email: input.email, passwordHash, role: 'USER' },
  });
  return authResponse(user);
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // The same message for "no such user" and "wrong password" avoids revealing which emails exist.
  const valid = user ? await bcrypt.compare(input.password, user.passwordHash) : false;
  if (!user || !valid) throw new UnauthorizedError('Invalid email or password');
  return authResponse(user);
}
