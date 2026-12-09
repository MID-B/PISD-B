import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(env) {
  const source = readFileSync(new URL('../../lib/neon.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  class PrismaPg { constructor(config) { this.config = config; } }
  class PrismaNeon { constructor(config) { this.config = config; } }
  class PrismaClient { constructor({ adapter }) { this.adapter = adapter; } }
  const imports = {
    'server-only': {}, '@prisma/adapter-pg': { PrismaPg },
    '@prisma/adapter-neon': { PrismaNeon }, './generated/prisma/client': { PrismaClient },
  };
  const exports = {};
  runInNewContext(code, { exports, process: { env }, URL, require: name => imports[name] });
  return exports;
}

test('PostgreSQL adapter requires a CA and verifies TLS without URL overriding it', () => {
  const env = { POSTGRES_ADAPTER: 'pg', NEON_DATABASE_URL: 'postgresql://user:password@db.example/test?sslmode=require' };
  assert.throws(() => load(env).getNeonDatabase(), /POSTGRES_CA_CERT/);
  const client = load({ ...env, POSTGRES_CA_CERT: 'first\\nsecond' }).getNeonDatabase();
  assert.equal(client.adapter.config.ssl.ca, 'first\nsecond');
  assert.equal(client.adapter.config.ssl.rejectUnauthorized, true);
  assert.equal(new URL(client.adapter.config.connectionString).searchParams.has('sslmode'), false);
  assert.throws(() => load({ ...env, POSTGRES_CA_CERT: 'ca', NEON_DATABASE_URL: `${env.NEON_DATABASE_URL}&sslrootcert=x` }).getNeonDatabase(), /POSTGRES_CA_CERT/);
});

test('existing Neon adapter remains the default', () => {
  const client = load({ NEON_DATABASE_URL: 'postgresql://user:password@db.example/test' }).getNeonDatabase();
  assert.equal(client.adapter.constructor.name, 'PrismaNeon');
  assert.throws(() => load({ POSTGRES_ADAPTER: 'wrong', NEON_DATABASE_URL: 'postgresql://user:password@db.example/test' }).getNeonDatabase(), /POSTGRES_ADAPTER/);
});
