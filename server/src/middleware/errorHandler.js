/**
 * Central error handler — must be the LAST middleware registered in index.js.
 *
 * Services throw plain Errors with an optional `.status` property.
 * This translates them into consistent JSON responses so no controller
 * ever has to write its own error serialisation.
 *
 * Error shape: { error: string, ...(stack in development) }
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const status  = err.status || 500;
  const message = err.message || 'Internal server error';

  // Log unexpected server errors but don't leak stack traces to clients
  if (status === 500) {
    console.error('[error]', err);
  }

  res.status(status).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && status === 500
      ? { stack: err.stack }
      : {}),
  });
}

module.exports = errorHandler;