import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { v4 as uuidv4 } from 'uuid';
import { ApiResponseBuilder } from '../response/api-response.builder';
import { IGNORE_TRANSFORM_KEY } from '../decorators/ignore-transform.decorator';

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, any> {
    constructor(private reflector: Reflector) { }

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const httpContext = context.switchToHttp();
        const request = httpContext.getRequest();

        const traceId = request.headers['x-trace-id'] || uuidv4();
        request.headers['x-trace-id'] = traceId;

        const ignoreTransform = this.reflector.get<boolean>(
            IGNORE_TRANSFORM_KEY,
            context.getHandler(),
        );

        if (ignoreTransform) {
            return next.handle();
        }

        const response = httpContext.getResponse();
        const status = response.statusCode;
        const customCode = `TG_DL_${status}`;

        return next.handle().pipe(
            map((data) => {
                return ApiResponseBuilder.create<T>()
                    .code(customCode)
                    .message('Operation Successful')
                    .traceId(traceId)
                    .data(data)
                    .build();
            }),
        );
    }
}