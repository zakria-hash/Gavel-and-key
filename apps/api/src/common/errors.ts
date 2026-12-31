import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { ZodError } from 'zod';

export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export function zodToDomainError(err: ZodError): DomainError {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.length ? issue.path.join('.') : '_form';
    if (!fields[key]) fields[key] = issue.message;
  }
  const first = Object.values(fields)[0] ?? 'Please check the form and try again.';
  return new DomainError('VALIDATION_ERROR', 400, first, fields);
}

function isClientHttpError(err: unknown): err is { status: number } {
  if (!err || typeof err !== 'object' || !('status' in err)) return false;
  const status = (err as { status?: unknown }).status;
  return typeof status === 'number' && status >= 400 && status < 500;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong. Please try again.';
    let fields: Record<string, string> | undefined;
    let details: Record<string, unknown> | undefined;

    if (exception instanceof DomainError) {
      status = exception.status;
      code = exception.code;
      message = exception.message;
      fields = exception.fields;
      details = exception.details;
    } else if (exception instanceof ZodError) {
      const mapped = zodToDomainError(exception);
      status = 400;
      code = mapped.code;
      message = mapped.message;
      fields = mapped.fields;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = status === 404 ? 'NOT_FOUND' : `HTTP_${status}`;
      message = status === 404 ? 'Not found.' : exception.message;
    } else if (isClientHttpError(exception)) {
      // Express body-parser and other middleware errors carry a 4xx status (for example 413 too large).
      status = exception.status;
      code = status === 413 ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST';
      message = status === 413 ? 'The request body is too large.' : 'Bad request.';
    }

    if (status >= 500) {
      // Never leak stack traces, SQL or secrets to clients.
      console.error(
        JSON.stringify({
          level: 'error',
          requestId: (req as { requestId?: string }).requestId,
          message: exception instanceof Error ? exception.message : 'unknown error',
        }),
      );
    }

    const body: Record<string, unknown> = { error: { code, message } };
    if (fields) (body.error as Record<string, unknown>).fields = fields;
    if (details) (body.error as Record<string, unknown>).details = details;
    res.status(status || HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
