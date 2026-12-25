const FORBIDDEN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|GRANT|REVOKE|TRIGGER|REPLACE\s+INTO)\b/i;

export class SqlGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SqlGuardError";
  }
}

function stripSqlNoise(sql: string): string {
  return sql
    .replace(/--.*$/gm, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""');
}

export function assertReadOnlySql(raw: string): string {
  if (typeof raw !== "string") {
    throw new SqlGuardError("Query must be text.");
  }

  const trimmed = raw.trim().replace(/;+\s*$/g, "");
  if (!trimmed) {
    throw new SqlGuardError("Enter a SELECT or WITH query.");
  }
  if (trimmed.length > 8000) {
    throw new SqlGuardError("Query is too long. Keep it under 8,000 characters.");
  }

  const cleaned = stripSqlNoise(trimmed).trim();
  if (cleaned.includes(";")) {
    throw new SqlGuardError("Only a single statement is allowed.");
  }
  if (!/^(WITH|SELECT)\b/i.test(cleaned)) {
    throw new SqlGuardError("Only SELECT and WITH queries can run in this explorer.");
  }
  if (FORBIDDEN.test(cleaned)) {
    throw new SqlGuardError("Write, schema, and administrative statements are blocked.");
  }

  return trimmed;
}
