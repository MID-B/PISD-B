import 'server-only';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient, type Prisma } from './generated/prisma/client';

let database: PrismaClient | undefined;

export function getNeonDatabase() {
  const connectionString = process.env.NEON_DATABASE_URL;
  if (!connectionString) throw new Error('NEON_DATABASE_URL belum diatur.');

  database ??= new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
  return database;
}

export async function readNeon<T>(query: (transaction: Prisma.TransactionClient) => Promise<T>) {
  return getNeonDatabase().$transaction(async (transaction) => {
    await transaction.$executeRaw`SET TRANSACTION READ ONLY`;
    return query(transaction);
  });
}
