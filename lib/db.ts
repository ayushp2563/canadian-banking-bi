import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { WAREHOUSE_PATH } from "@/lib/paths";

let readOnlyDb: DatabaseSync | null = null;

export function getWarehouse(): DatabaseSync {
  if (!readOnlyDb) {
    if (!fs.existsSync(WAREHOUSE_PATH)) {
      throw new Error("Warehouse database is missing. Run the ETL pipeline first.");
    }
    readOnlyDb = new DatabaseSync(WAREHOUSE_PATH, { readOnly: true });
  }
  return readOnlyDb;
}

export function openWritableCopy(dbPath: string): DatabaseSync {
  return new DatabaseSync(dbPath);
}

export type SqlRow = Record<string, unknown>;

type SqlParam = string | number | bigint | null;

export function queryAll(sql: string, params: SqlParam[] = []): SqlRow[] {
  const stmt = getWarehouse().prepare(sql);
  return (params.length ? stmt.all(...params) : stmt.all()) as SqlRow[];
}

export function queryOne(sql: string, params: SqlParam[] = []): SqlRow | undefined {
  const stmt = getWarehouse().prepare(sql);
  return (params.length ? stmt.get(...params) : stmt.get()) as SqlRow | undefined;
}
