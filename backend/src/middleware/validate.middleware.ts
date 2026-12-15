import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          res.status(400).json({
            error: 'Invalid route parameters',
            code: 'VALIDATION_ERROR',
            details: result.error.flatten().fieldErrors,
          });
          return;
        }
        req.params = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          res.status(400).json({
            error: 'Invalid query parameters',
            code: 'VALIDATION_ERROR',
            details: result.error.flatten().fieldErrors,
          });
          return;
        }
        req.query = result.data;
      }

      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          res.status(400).json({
            error: 'Validation failed',
            code: 'VALIDATION_ERROR',
            details: result.error.flatten().fieldErrors,
          });
          return;
        }
        req.body = result.data;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
