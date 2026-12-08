import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Response } from 'express';
import type { ApiErrorDetail, ApiErrorResponse } from '../interfaces/api-response.interface.js';
import type { RequestWithId } from '../interfaces/request-with-id.interface.js';
import { isRecord } from '../utils/env.util.js';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      this.logger.error('Unhandled non-HTTP exception', String(exception));
      return;
    }

    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<RequestWithId>();
    const response = ctx.getResponse<Response>();

    const path = String(httpAdapter.getRequestUrl(request) ?? request.originalUrl ?? request.url);
    const timestamp = new Date().toISOString();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message = 'Internal server error';
    let details: ApiErrorResponse['details'];

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = HttpStatus[statusCode] ?? 'Error';
      } else if (isRecord(exceptionResponse)) {
        error =
          typeof exceptionResponse.error === 'string'
            ? exceptionResponse.error
            : (HttpStatus[statusCode] ?? 'Error');

        if (Array.isArray(exceptionResponse.message)) {
          message = 'Validation failed';
          details = exceptionResponse.message.map((item): ApiErrorDetail => ({
            message: String(item),
          }));
        } else if (typeof exceptionResponse.message === 'string') {
          message = exceptionResponse.message;
        } else {
          message = exception.message;
        }

        if (Array.isArray(exceptionResponse.details)) {
          details = exceptionResponse.details as ApiErrorDetail[];
        } else if (isRecord(exceptionResponse.details)) {
          details = exceptionResponse.details;
        }
      } else {
        message = exception.message;
        error = HttpStatus[statusCode] ?? 'Error';
      }

      if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
        this.logger.error(
          `HTTP ${statusCode} on ${request.method} ${path} [reqId=${request.requestId ?? 'n/a'}]: ${message}`,
        );
      }
    } else {
      const errName = exception instanceof Error ? exception.name : 'UnknownError';
      this.logger.error(
        `Unhandled ${errName} on ${request.method} ${path} [reqId=${request.requestId ?? 'n/a'}]`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const body: ApiErrorResponse = {
      success: false,
      statusCode,
      error,
      message,
      ...(details !== undefined ? { details } : {}),
      timestamp,
      path,
      ...(request.requestId ? { requestId: request.requestId } : {}),
    };

    httpAdapter.reply(response, body, statusCode);
  }
}
