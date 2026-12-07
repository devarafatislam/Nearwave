import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Every error the API raises on purpose has a stable machine-readable `errorCode`
 * that the mobile app switches on; `message` is for humans and may change.
 */
export class ApiError extends HttpException {
  constructor(status: HttpStatus, errorCode: string, message: string, details?: Record<string, unknown>) {
    super({ statusCode: status, errorCode, message, ...(details ? { details } : {}) }, status);
  }

  static badRequest(errorCode: string, message: string) {
    return new ApiError(HttpStatus.BAD_REQUEST, errorCode, message);
  }
  static unauthorized(errorCode: string, message: string) {
    return new ApiError(HttpStatus.UNAUTHORIZED, errorCode, message);
  }
  static forbidden(errorCode: string, message: string) {
    return new ApiError(HttpStatus.FORBIDDEN, errorCode, message);
  }
  static notFound(errorCode = 'not_found', message = 'Not found') {
    return new ApiError(HttpStatus.NOT_FOUND, errorCode, message);
  }
  static conflict(errorCode: string, message: string, details?: Record<string, unknown>) {
    return new ApiError(HttpStatus.CONFLICT, errorCode, message, details);
  }
  static tooMany(errorCode: string, message: string) {
    return new ApiError(HttpStatus.TOO_MANY_REQUESTS, errorCode, message);
  }
}
