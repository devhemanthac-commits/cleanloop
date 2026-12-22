import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

/**
 * In-process Cloudflare D1 adapter backed by SQLite (`better-sqlite3`)
 * so integration tests run real D1 migrations, foreign keys, and SQL queries.
 */
export function createTestD1(): D1Database {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const schemaPath = path.resolve(process.cwd(), 'apps/api/migrations/0001_initial_schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  sqlite.exec(schemaSql);

  class Prepared implements D1PreparedStatement {
    constructor(
      private readonly db: Database.Database,
      private readonly sql: string,
      private readonly params: unknown[] = []
    ) {}

    bind(...values: unknown[]): D1PreparedStatement {
      return new Prepared(this.db, this.sql, values);
    }

    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const stmt = this.db.prepare(this.sql);
      const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    }

    async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const stmt = this.db.prepare(this.sql);
      const info = stmt.run(...this.params);
      return {
        results: [] as T[],
        success: true,
        meta: {
          duration: 1,
          size_after: 0,
          rows_read: 0,
          rows_written: info.changes,
          last_row_id: Number(info.lastInsertRowid),
          changed_db: info.changes > 0,
          changes: info.changes,
        },
      };
    }

    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const stmt = this.db.prepare(this.sql);
      const rows = stmt.all(...this.params) as T[];
      return {
        results: rows,
        success: true,
        meta: {
          duration: 1,
          size_after: 0,
          rows_read: rows.length,
          rows_written: 0,
          last_row_id: 0,
          changed_db: false,
          changes: 0,
        },
      };
    }

    async raw<T = unknown[]>(): Promise<T[]> {
      const stmt = this.db.prepare(this.sql);
      return stmt.raw().all(...this.params) as T[];
    }
  }

  return {
    prepare(query: string) {
      return new Prepared(sqlite, query);
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const out: D1Result<T>[] = [];
      for (const s of statements) {
        out.push(await s.run<T>());
      }
      return out;
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 1 };
    },
  } as unknown as D1Database;
}

/**
 * In-memory Cloudflare R2 bucket adapter for testing private evidence put/get/delete.
 */
export function createTestR2(): R2Bucket {
  const store = new Map<string, { bytes: Uint8Array; httpMetadata?: R2HTTPMetadata }>();

  return {
    async put(key: string, value: ArrayBuffer | ArrayBufferView | string | ReadableStream | Blob | null, options?: R2PutOptions) {
      let bytes: Uint8Array;
      if (value instanceof Uint8Array) {
        bytes = value;
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value);
      } else if (typeof value === 'string') {
        bytes = new TextEncoder().encode(value);
      } else if (value && 'arrayBuffer' in value) {
        bytes = new Uint8Array(await value.arrayBuffer());
      } else {
        bytes = new Uint8Array();
      }
      store.set(key, { bytes, httpMetadata: options?.httpMetadata as R2HTTPMetadata });
      return { key, size: bytes.byteLength } as unknown as R2Object;
    },
    async get(key: string) {
      const item = store.get(key);
      if (!item) return null;
      return {
        key,
        size: item.bytes.byteLength,
        httpMetadata: item.httpMetadata ?? {},
        async arrayBuffer() {
          return item.bytes.buffer.slice(
            item.bytes.byteOffset,
            item.bytes.byteOffset + item.bytes.byteLength
          );
        },
      } as unknown as R2ObjectBody;
    },
    async delete(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) store.delete(k);
    },
  } as unknown as R2Bucket;
}
