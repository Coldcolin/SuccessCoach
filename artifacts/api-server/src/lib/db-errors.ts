/**
 * Classifies errors thrown out of the database layer (drizzle wraps the
 * underlying pg error with a "Failed query: ..." prefix and the original
 * error attached as `cause`).
 *
 * Returning a structured shape from one place keeps routes free of
 * boilerplate try/catch — the global error middleware can hand any
 * unknown error to `classifyDbError` and produce a meaningful HTTP
 * response when it recognises one.
 */

export type DbErrorKind =
  | "auth"             // 28P01, 28000 — invalid credentials/role
  | "connection"       // ECONNREFUSED / ENETUNREACH / ETIMEDOUT / ENOTFOUND
  | "tls"              // SSL handshake / cert validation
  | "schema"           // 42P01 undefined_table, 42703 undefined_column, 3D000 invalid_catalog
  | "constraint"       // 23xxx — integrity violations
  | "query"            // catch-all for drizzle "Failed query: ..." wrappers
  | "unknown";

export interface ClassifiedDbError {
  kind: DbErrorKind;
  /** Stable, machine-readable error code for API responses. */
  code: string;
  /** HTTP status to use when surfacing this to a client. */
  status: number;
  /** Safe-to-return message. Underlying details remain in the log payload only. */
  publicMessage: string;
  /** Original message preserved for logs. */
  message: string;
  /** pg's own SQLSTATE / Node errno code, if any. */
  driverCode: string | undefined;
}

interface PgLikeError {
  message?: string;
  code?: string;
  cause?: unknown;
  errno?: string | number;
  detail?: string;
}

function asPgLike(err: unknown): PgLikeError | undefined {
  if (err && typeof err === "object") {
    return err as PgLikeError;
  }
  return undefined;
}

function pickDriverCode(top: PgLikeError | undefined, cause: PgLikeError | undefined): string | undefined {
  return cause?.code ?? top?.code;
}

const CONNECTION_ERRNOS = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
]);

/**
 * Returns a classified shape if the error originated from the DB layer,
 * or undefined otherwise so the caller can fall back to a generic 500.
 */
export function classifyDbError(err: unknown): ClassifiedDbError | undefined {
  const top = asPgLike(err);
  if (!top) return undefined;

  const cause = asPgLike(top.cause);
  const message = String(top.message ?? "");
  const causeMessage = String(cause?.message ?? "");
  const combined = `${message} ${causeMessage}`.toLowerCase();
  const driverCode = pickDriverCode(top, cause);

  const isDrizzleQueryWrap = message.startsWith("Failed query:");

  // Auth failures during connection / SCRAM exchange.
  if (
    driverCode === "28P01" ||
    driverCode === "28000" ||
    combined.includes("password authentication failed") ||
    combined.includes("no pg_hba.conf entry")
  ) {
    return {
      kind: "auth",
      code: "DB_AUTH_FAILED",
      status: 503,
      publicMessage: "Database is unavailable",
      message,
      driverCode,
    };
  }

  // Low-level network failures reaching the DB host.
  if (
    (driverCode && CONNECTION_ERRNOS.has(driverCode)) ||
    (typeof top.errno === "string" && CONNECTION_ERRNOS.has(top.errno))
  ) {
    return {
      kind: "connection",
      code: "DB_UNREACHABLE",
      status: 503,
      publicMessage: "Database is unavailable",
      message,
      driverCode,
    };
  }

  // TLS / SSL handshake problems.
  if (
    combined.includes("ssl") &&
    (combined.includes("handshake") ||
      combined.includes("certificate") ||
      combined.includes("self signed"))
  ) {
    return {
      kind: "tls",
      code: "DB_TLS_ERROR",
      status: 503,
      publicMessage: "Database is unavailable",
      message,
      driverCode,
    };
  }

  // Schema problems — usually a deployment/migration mismatch.
  if (driverCode === "42P01" || driverCode === "42703" || driverCode === "3D000") {
    return {
      kind: "schema",
      code: "DB_SCHEMA_MISMATCH",
      status: 500,
      publicMessage: "Internal server error",
      message,
      driverCode,
    };
  }

  // Integrity constraint violations — these typically map to client errors.
  if (typeof driverCode === "string" && driverCode.startsWith("23")) {
    return {
      kind: "constraint",
      code: "DB_CONSTRAINT_VIOLATION",
      status: 409,
      publicMessage: "The request conflicts with existing data",
      message,
      driverCode,
    };
  }

  // Anything else drizzle wrapped is still clearly a DB problem.
  if (isDrizzleQueryWrap) {
    return {
      kind: "query",
      code: "DB_QUERY_FAILED",
      status: 500,
      publicMessage: "Internal server error",
      message,
      driverCode,
    };
  }

  return undefined;
}

/**
 * Build a log-friendly description of a DB error without leaking secrets
 * (e.g. connection strings) into the payload.
 */
export function describeDbError(err: unknown): {
  kind: DbErrorKind | "non-db";
  code: string | undefined;
  driverCode: string | undefined;
  message: string;
  detail: string | undefined;
} {
  const classified = classifyDbError(err);
  const top = asPgLike(err);
  const cause = asPgLike(top?.cause);

  return {
    kind: classified?.kind ?? "non-db",
    code: classified?.code,
    driverCode: classified?.driverCode ?? cause?.code ?? top?.code,
    message: String(top?.message ?? err),
    detail: cause?.detail ?? top?.detail,
  };
}
