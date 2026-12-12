/**
 * Typed application errors. Services throw these; the error-handling middleware
 * turns them into HTTP responses of the form { "error": "<message>" }.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** 400: the request is malformed or breaks a business rule. */
export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, message);
  }
}

/** 401: missing, invalid or expired credentials. */
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, message);
  }
}

/** 403: authenticated, but not allowed to do this. */
export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(403, message);
  }
}

/** 404: the resource does not exist. */
export class NotFoundError extends AppError {
  constructor(message: string) {
    super(404, message);
  }
}

/** 409: the request conflicts with the current state (duplicate code, not enough seats, ...). */
export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, message);
  }
}
