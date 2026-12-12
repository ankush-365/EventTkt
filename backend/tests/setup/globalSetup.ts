import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';

/**
 * Builds a fresh, throwaway test database once before the whole suite:
 * delete the old test.db file, then create the tables from the Prisma schema.
 * (Only ever touches prisma/test.db, never the dev database.)
 */
export default function globalSetup() {
  const testDb = path.join(__dirname, '..', '..', 'prisma', 'test.db');
  rmSync(testDb, { force: true });
  rmSync(`${testDb}-journal`, { force: true });
  execSync('npx prisma db push --skip-generate', {
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: 'file:./test.db' },
  });
}
