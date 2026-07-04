import { Request, Response, NextFunction } from 'express';
import { logger } from '@novaflow/shared';

export interface AppError extends Error {
  statusCode?: number;
  errors?: any;
}

export function errorHandler(
  err: AppError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
) {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  logger.error({
    msg: 'Error handled by global handler',
    error: err.message,
    stack: err.stack,
    statusCode,
  });

  res.status(statusCode).json({
    status: 'error',
    statusCode,
    message,
    errors: err.errors || undefined,
  });
}
