// Runs before every test file: point the app at a dedicated test database (a real SQLite file, separate from dev.db).
process.env.DATABASE_URL = 'file:./test.db?connection_limit=1';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
