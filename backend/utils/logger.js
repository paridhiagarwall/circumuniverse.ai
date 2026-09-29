import crypto from 'node:crypto';
import pino from 'pino';
import pinoHttp from 'pino-http';

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

// Exported so tests can build a logger with the identical config pointed at
// a captured stream, without needing to intercept the app's real logger.
export const REDACT_PATHS = { paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'], censor: '[redacted]' };

// One structured logger for the whole app (startup/shutdown, unhandled
// errors, and per-request access logs below) instead of bare console.log/
// console.error scattered across the codebase — see issue #126. JSON in
// production (what Render's log viewer and any future log shipper expect);
// coloured and human-readable in dev. Silent in tests so 274+ vitest runs
// don't drown each other's output; set LOG_LEVEL to override either way.
export const logger = pino({
  level: process.env.LOG_LEVEL || (isTest ? 'silent' : isProd ? 'info' : 'debug'),
  // The JWT and any cookie must never reach a log line, structured or not.
  redact: REDACT_PATHS,
  transport: !isProd && !isTest ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } : undefined,
});

// Per-request access logging (issue #138: "no way to reconstruct what hit
// this API in the last hour without Render's raw stdout"). Every request
// gets one structured line — method, path, status, response time — tagged
// with a correlation id that is also echoed back as X-Request-Id, so a
// specific customer report can be traced to its exact log line. pino-http
// attaches `req.log`/`res.log`, used in errorMiddleware.js's last-resort
// handler instead of a bare console.error. The request body is never
// logged (pino-http's default serializers don't include it) — only the
// Authorization header needs explicit redaction, handled above.
export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const id = req.headers['x-request-id'] || crypto.randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel: (req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  customSuccessMessage: (req, res) => `${req.method} ${req.originalUrl || req.url} ${res.statusCode}`,
  customErrorMessage: (req, res, err) => `${req.method} ${req.originalUrl || req.url} ${res.statusCode} - ${err.message}`,
  // Health checks and Render's uptime pings would otherwise dominate the log
  // volume with nothing to learn from.
  autoLogging: { ignore: shouldSkipAccessLog },
});

export function shouldSkipAccessLog(req) {
  return req.url === '/health';
}
