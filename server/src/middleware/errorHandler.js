import { env } from '../config/env.js';

export class AppError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, _req, res, _next) {
  // Handle invalid JSON bodies
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }

  // Handle MongoDB duplicate key errors
  if (err && err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return res.status(409).json({
      error: `Duplicate entry for ${fields.join(', ') || 'unique field'}.`,
    });
  }

  // Handle Mongoose validation errors
  if (err && err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({ error: messages.join(' ') || 'Validation failed.' });
  }

  // Handle Mongoose cast errors
  if (err && err.name === 'CastError') {
    return res.status(400).json({ error: `Invalid value for ${err.path}.` });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode >= 500 && env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err.message || 'Unexpected error occurred.';

  if (statusCode >= 500) {
    console.error('[Error]', err);
  }

  const payload = { error: message };
  if (err.details !== undefined) {
    payload.details = err.details;
  }

  return res.status(statusCode).json(payload);
}
