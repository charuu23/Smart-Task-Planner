export class AppError extends Error {
  constructor(message, statusCode = 400, code = "BAD_REQUEST", details = undefined) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function isAppError(error) {
  return error instanceof AppError;
}
