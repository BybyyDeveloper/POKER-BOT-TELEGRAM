import app from "./app";
import { logger } from "./lib/logger";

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

app.listen(port, async (err?: Error) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  if (process.env["BOT_TOKEN"]) {
    const { startBot } = await import("./bot/index");
    try {
      await startBot();
    } catch (botErr) {
      logger.error({ err: botErr }, "Failed to start Telegram bot");
    }
  } else {
    logger.warn("BOT_TOKEN not set — Telegram bot will not start");
  }
});
