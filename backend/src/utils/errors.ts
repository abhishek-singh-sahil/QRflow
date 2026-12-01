export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  badRequest: (message: string, details?: unknown, code = 'BAD_REQUEST') =>
    new AppError(400, code, message, details),
  unauthorized: (message = 'Authentication required', code = 'UNAUTHORIZED') =>
    new AppError(401, code, message),
  forbidden: (message = 'You do not have permission to perform this action', code = 'FORBIDDEN') =>
    new AppError(403, code, message),
  notFound: (message = 'Requested resource was not found', code = 'NOT_FOUND') =>
    new AppError(404, code, message),
  conflict: (message: string, code = 'CONFLICT') =>
    new AppError(409, code, message),
  tooManyRequests: (message = 'Too many requests. Please try again later.', code = 'RATE_LIMITED') =>
    new AppError(429, code, message),
  internal: (message = 'An unexpected error occurred', code = 'INTERNAL_ERROR') =>
    new AppError(500, code, message),
};
