/**
 * Application error hierarchy and response mapping.
 *
 * Throw these from services/actions/repositories. Route handlers and server
 * actions convert them with `toErrorResponse` so clients never see internal
 * messages or stack traces.
 */

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "CONFIGURATION_ERROR"
  | "UPSTREAM_ERROR"
  | "INTERNAL_ERROR";

export interface AppErrorOptions {
  code?: string;
  status?: number;
  expose?: boolean;
  details?: unknown;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly expose: boolean;
  readonly details?: unknown;
  readonly cause?: unknown;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(message);
    this.name = new.target.name;
    this.code = (options.code as ErrorCode) ?? "INTERNAL_ERROR";
    this.status = options.status ?? 500;
    this.expose = options.expose ?? this.status < 500;
    this.details = options.details;
    this.cause = options.cause;
  }
}

export class ValidationError extends AppError {
  constructor(message = "Invalid input", details?: unknown) {
    super(message, { code: "VALIDATION_ERROR", status: 400, details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, { code: "UNAUTHORIZED", status: 401 });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to do that") {
    super(message, { code: "FORBIDDEN", status: 403 });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found", details?: unknown) {
    super(message, { code: "NOT_FOUND", status: 404, details });
  }
}

export class ConflictError extends AppError {
  constructor(message = "The record was changed by someone else", details?: unknown) {
    super(message, { code: "CONFLICT", status: 409, details });
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests. Please try again later.", details?: unknown) {
    super(message, { code: "RATE_LIMITED", status: 429, details });
  }
}

export class ConfigurationError extends AppError {
  constructor(message = "The application is not configured correctly", details?: unknown) {
    super(message, { code: "CONFIGURATION_ERROR", status: 500, expose: false, details });
  }
}

export class UpstreamError extends AppError {
  constructor(message = "An upstream service failed", details?: unknown) {
    super(message, { code: "UPSTREAM_ERROR", status: 502, expose: false, details });
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ErrorResponse {
  status: number;
  body: ErrorResponseBody;
}

/**
 * Maps any thrown value to a safe HTTP response shape. Unknown errors are
 * collapsed to a generic 500 so internals never leak.
 */
export function toErrorResponse(error: unknown): ErrorResponse {
  if (isAppError(error)) {
    return {
      status: error.status,
      body: {
        error: {
          code: error.code,
          message: error.expose ? error.message : "Something went wrong",
          ...(error.expose && error.details !== undefined
            ? { details: error.details }
            : {}),
        },
      },
    };
  }

  return {
    status: 500,
    body: {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong",
      },
    },
  };
}
