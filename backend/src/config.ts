import dotenv from 'dotenv';

dotenv.config({ quiet: true });

/** Reads a required environment variable, failing fast at startup if it is missing. */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  /** bcrypt cost factor; lowered in tests to keep the suite fast. */
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 10),
};
