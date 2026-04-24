/**
 * Zod Validation Middleware
 *
 * Validates request body, query, or params against a Zod schema.
 * Returns 400 with structured errors on validation failure.
 * Used on all mutation endpoints for consistent input validation.
 */
import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

type ValidationTarget = 'body' | 'query' | 'params';

/**
 * Validate request data against a Zod schema.
 *
 * Usage:
 *   router.post('/patients', validate(createPatientSchema), handler)
 *   router.get('/patients', validate(searchSchema, 'query'), handler)
 */
export function validate(schema: ZodSchema, target: ValidationTarget = 'body') {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = target === 'body' ? req.body
        : target === 'query' ? req.query
        : req.params;

      const parsed = schema.parse(data);

      // Replace request data with parsed (coerced/defaulted) values
      if (target === 'body') req.body = parsed;
      else if (target === 'query') (req as any).validatedQuery = parsed;
      else (req as any).validatedParams = parsed;

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: error.errors.map((e) => ({
            field: e.path.join('.'),
            message: e.message,
            code: e.code,
          })),
        });
      }

      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request data',
      });
    }
  };
}

/**
 * Validate multiple targets in one call.
 *
 * Usage:
 *   router.post('/sessions',
 *     validateAll({ body: scheduleSessionSchema, query: paginationSchema }),
 *     handler
 *   )
 */
export function validateAll(schemas: Partial<Record<ValidationTarget, ZodSchema>>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const allErrors: { target: string; field: string; message: string }[] = [];

    for (const [target, schema] of Object.entries(schemas)) {
      if (!schema) continue;
      const data = target === 'body' ? req.body
        : target === 'query' ? req.query
        : req.params;

      try {
        const parsed = schema.parse(data);
        if (target === 'body') req.body = parsed;
        else if (target === 'query') (req as any).validatedQuery = parsed;
        else (req as any).validatedParams = parsed;
      } catch (error) {
        if (error instanceof ZodError) {
          error.errors.forEach((e) => {
            allErrors.push({
              target,
              field: e.path.join('.'),
              message: e.message,
            });
          });
        }
      }
    }

    if (allErrors.length > 0) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: allErrors,
      });
    }

    next();
  };
}
