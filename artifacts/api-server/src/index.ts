import { verifyDbConnection } from "@workspace/db";
import app from "./app";
import { logger } from "./lib/logger";
import { describeDbError } from "./lib/db-errors";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function main(): Promise<void> {
  try {
    await verifyDbConnection();
    logger.info("Database connection verified");
  } catch (err) {
    const info = describeDbError(err);
    logger.fatal(
      { err: info },
      "Database health probe failed at startup — refusing to serve requests",
    );
    process.exit(1);
  }

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");
  });
}

main();
