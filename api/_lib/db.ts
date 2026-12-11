import {neon} from "@neondatabase/serverless";

export type SqlRow = Record<string, unknown>;
export type SqlTag = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<SqlRow[]>;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

let testSqlOverride: SqlTag | null = null;
let cachedUrl: string | null = null;
let cachedSql: SqlTag | null = null;

export function setSqlForTests(mock: SqlTag | null): void {
  testSqlOverride = mock;
}

export function getSql(): SqlTag {
  if (testSqlOverride) return testSqlOverride;

  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new ConfigError("DATABASE_URL is not configured.");
  }
  if (!cachedSql || cachedUrl !== url) {
    cachedUrl = url;
    cachedSql = neon(url) as unknown as SqlTag;
  }
  return cachedSql;
}
