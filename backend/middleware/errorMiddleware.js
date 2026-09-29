export const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

export const errorHandler = (err, req, res, next) => {
  // Errors thrown before any route handler runs (e.g. express.json() on
  // malformed JSON) carry their own statusCode/status (400) but never touch
  // res.statusCode, which was otherwise misclassifying them as 500s.
  const statusCode = err.statusCode || err.status || (res.statusCode === 200 ? 500 : res.statusCode);
  res.status(statusCode);

  const isProd = process.env.NODE_ENV === 'production';
  // Every controller catches its own expected errors and responds directly
  // with a hand-written message — nothing reaches this last-resort handler
  // except the deliberate 404 from notFound() above (safe: just "Not Found
  // - <path>") or a genuinely unexpected error, whose raw message can carry
  // internal detail (DB column/constraint names, query fragments) that
  // shouldn't reach a client in production.
  const safeMessage = !isProd || statusCode === 404 ? err.message : 'Something went wrong. Please try again.';

  if (isProd && statusCode !== 404) {
    // req.log comes from pino-http (see utils/logger.js) — already tagged
    // with this request's correlation id, the same one echoed back as
    // X-Request-Id, so a report of "it failed" can be traced to one log line.
    (req.log || console).error({ err }, 'Unhandled error');
  }

  res.json({
    message: safeMessage,
    requestId: req.id,
    stack: isProd ? null : err.stack,
  });
};
