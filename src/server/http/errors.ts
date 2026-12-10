export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(message = '资源不存在'): never {
  throw new AppError(404, 'not_found', message);
}

export function badRequest(message: string, details?: unknown): never {
  throw new AppError(400, 'bad_request', message, details);
}

export function conflict(message: string, details?: unknown): never {
  throw new AppError(409, 'conflict', message, details);
}

export function forbidden(message = '当前角色无权执行此操作'): never {
  throw new AppError(403, 'forbidden', message);
}

export function unprocessable(message: string, details?: unknown): never {
  throw new AppError(422, 'unprocessable', message, details);
}
