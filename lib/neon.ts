import 'server-only';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from './generated/prisma/client';

let database: PrismaClient | undefined;

export function getNeonDatabase() {
  const connectionString = process.env.NEON_DATABASE_URL;
  if (!connectionString) throw new Error('NEON_DATABASE_URL belum diatur.');

  if (!database) {
    if (process.env.POSTGRES_ADAPTER && !['pg', 'neon'].includes(process.env.POSTGRES_ADAPTER)) {
      throw new Error('POSTGRES_ADAPTER tidak valid.');
    }
    let adapter: PrismaPg | PrismaNeon;
    if (process.env.POSTGRES_ADAPTER === 'pg') {
      const ca = process.env.POSTGRES_CA_CERT;
      if (!ca) throw new Error('POSTGRES_CA_CERT belum diatur.');
      const url = new URL(connectionString);
      if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
        throw new Error('URL database PostgreSQL tidak valid.');
      }
      if (['sslcert', 'sslkey', 'sslrootcert'].some((name) => url.searchParams.has(name))) {
        throw new Error('Atur sertifikat melalui POSTGRES_CA_CERT, bukan parameter URL.');
      }
      url.searchParams.delete('sslmode');
      adapter = new PrismaPg({
        connectionString: url.toString(),
        ssl: { ca: ca.replace(/\\n/g, '\n'), rejectUnauthorized: true },
      });
    } else {
      adapter = new PrismaNeon({ connectionString });
    }
    database = new PrismaClient({ adapter });
  }
  return database;
}

export async function readNeon<T>(
  query: (transaction: Prisma.TransactionClient) => Promise<T>,
  options: { maxWait?: number; timeout?: number } = {},
) {
  return getNeonDatabase().$transaction(async (transaction) => {
    await transaction.$executeRaw`SET TRANSACTION READ ONLY`;
    return query(transaction);
  }, options);
}
