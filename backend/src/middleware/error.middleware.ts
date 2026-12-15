import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'ROUTE_NOT_FOUND',
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Handle PostgreSQL constraint errors cleanly
  const pgErr = err as { code?: string; detail?: string; message?: string };
  if (pgErr?.code === '23505') {
    res.status(409).json({
      error: 'A record with this unique identifier already exists.',
      code: 'DUPLICATE_RECORD',
    });
    return;
  }
  if (pgErr?.code === '23503') {
    res.status(400).json({
      error: 'Referenced record does not exist.',
      code: 'FOREIGN_KEY_VIOLATION',
    });
    return;
  }
  if (pgErr?.code === '23514') {
    res.status(400).json({
      error: 'Operation violates data integrity constraints.',
      code: 'CHECK_VIOLATION',
    });
    return;
  }

  console.error('Unhandled API error:', err);
  res.status(500).json({
    error: env.NODE_ENV === 'production' ? 'Internal server error' : pgErr?.message || 'Internal server error',
    code: 'INTERNAL_SERVER_ERROR',
  });
}
