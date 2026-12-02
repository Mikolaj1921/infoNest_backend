//require('dotenv').config();

// ua: клієнт для роботи з базою даних PostgreSQL через prisma orm

// must have - pg and @prisma/adapter-pg in prisma 7+
const { PrismaClient } = require('@prisma/client');
const { Pool } = require('pg');
const { PrismaPg } = require('@prisma/adapter-pg');
const config = require('./index'); // load validated config

const connectionString = config.DATABASE_URL;

// ua: захист від підключення до основної бази під час тестування
if (process.env.NODE_ENV === 'test') {
  if (!connectionString) {
    throw new Error(
      'Unsafe test database connection: DATABASE_URL is missing.',
    );
  }

  let databaseHost;
  let databaseName;

  try {
    const parsedUrl = new URL(connectionString);

    databaseHost = parsedUrl.hostname;
    databaseName = parsedUrl.pathname.replace(/^\/+/, '');
  } catch {
    throw new Error(
      'Unsafe test database connection: DATABASE_URL is invalid.',
    );
  }

  const expectedTestHost =
    'ep-green-smoke-anwilv91-pooler.c-6.us-east-1.aws.neon.tech';

  if (databaseHost !== expectedTestHost || databaseName !== 'neondb') {
    throw new Error(
      `Unsafe database connection during tests: ${databaseHost}/${databaseName}. ` +
        'Prisma initialization aborted.',
    );
  }
}

const pool = new Pool({ connectionString });

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
  log: ['query', 'info', 'warn', 'error'],
});

module.exports = prisma;
