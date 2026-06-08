import express, { type Express, type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import rateLimit from "express-rate-limit";
import router from "./routes/index.js";
import { logger } from "./lib/logger.js";
import { classifyDbError } from "./lib/db-errors.js";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.set("trust proxy", 1);
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const globalLimiter = rateLimit({ windowMs: 60 * 1000, max: 120 });
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 20 });

app.use("/api", globalLimiter);
app.use("/api/sessions/morning", aiLimiter);
app.use("/api/sessions/evening", aiLimiter);
app.use("/api", router);

// Surface the real error (including `pg` cause) instead of letting Express
// swallow it with a generic 500. Without this, Drizzle's "Failed query" wrapper
// is logged but the underlying ECONNREFUSED / ENETUNREACH / SSL / relation-missing
// reason never reaches the logs. When the error is recognisably a DB problem,
// also surface a typed response code so clients (and on-call humans) don't
// have to guess whether it was a server bug.
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const e = err as { message?: string; code?: string; cause?: unknown; stack?: string } | undefined;
  const cause = e?.cause as { message?: string; code?: string; detail?: string } | undefined;
  const dbError = classifyDbError(err);

  req.log.error(
    {
      err: {
        message: e?.message,
        code: e?.code,
        stack: e?.stack,
        cause: cause
          ? { message: cause.message, code: cause.code, detail: cause.detail }
          : undefined,
      },
      db: dbError
        ? { kind: dbError.kind, code: dbError.code, driverCode: dbError.driverCode }
        : undefined,
    },
    dbError ? `database error (${dbError.kind})` : "unhandled route error",
  );

  if (res.headersSent) return;

  if (dbError) {
    res.status(dbError.status).json({
      success: false,
      error: { code: dbError.code, message: dbError.publicMessage },
    });
    return;
  }

  res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
});

export default app;
