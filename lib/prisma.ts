import { withAccelerate } from "@prisma/extension-accelerate";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/app/generated/prisma/client";

// node-postgres defaults are unsafe for a remote database: no connect timeout
// (a stalled TLS handshake blocks the request forever), no TCP keep-alive (a
// socket the server or network silently dropped is only noticed minutes later,
// as "Connection terminated unexpectedly"), and idle sockets are closed after
// 10s, so most navigations had to open a fresh connection. Any of these left
// server renders hanging on "Rendering..." until the user retried.
const POOL_CONFIG = {
  // Fail fast instead of hanging; the remote host's cold connect can take ~10s.
  connectionTimeoutMillis: 15_000,
  // Keep warm connections around between navigations (Prisma 6's default).
  idleTimeoutMillis: 300_000,
  // Detect sockets that died while idle so the pool discards them.
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  // Never let a single query on a broken socket hang a render indefinitely.
  query_timeout: 30_000,
} as const;

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }

  if (url.startsWith("prisma+postgres://")) {
    // Accelerate only adds optional query options, so it is used through the base client type.
    return new PrismaClient({ accelerateUrl: url }).$extends(
      withAccelerate(),
    ) as unknown as PrismaClient;
  }

  return new PrismaClient({
    adapter: new PrismaPg(
      { connectionString: url, ...POOL_CONFIG },
      {
        onPoolError: (error) => {
          // Errors from idle clients: the pool already dropped the client.
          console.warn("[prisma] Idle database connection lost:", error.message);
        },
      },
    ),
  });
}

type PrismaInstance = PrismaClient;

const globalForPrisma = globalThis as unknown as { prisma?: PrismaInstance };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
