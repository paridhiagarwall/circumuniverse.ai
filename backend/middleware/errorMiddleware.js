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
    console.error('Unhandled error:', err);
  }

  res.json({
    message: safeMessage,
    stack: isProd ? null : err.stack,
  });
};
