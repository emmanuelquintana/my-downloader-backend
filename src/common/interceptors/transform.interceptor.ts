// src/common/interceptors/transform.interceptor.ts
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Reflector } from '@nestjs/core'; // <--- IMPORTANTE
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { v4 as uuidv4 } from 'uuid';
import { ApiResponseBuilder } from '../response/api-response.builder';
import { IGNORE_TRANSFORM_KEY } from '../decorators/ignore-transform.decorator';

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, any> {
    // Inyectamos el Reflector para leer los decoradores
    constructor(private reflector: Reflector) { }

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const httpContext = context.switchToHttp();
        const request = httpContext.getRequest();

        // 0. Generar Trace ID temprano si no existe
        // Lo adjuntamos a los headers para que sea accesible en Controllers/Services
        const traceId = request.headers['x-trace-id'] || uuidv4();
        request.headers['x-trace-id'] = traceId;

        // 1. Preguntamos: ¿Este handler tiene la marca @IgnoreTransform?
        const ignoreTransform = this.reflector.get<boolean>(
            IGNORE_TRANSFORM_KEY,
            context.getHandler(),
        );

        // 2. Si es TRUE, retornamos la respuesta cruda (sin JSON wrapper)
        if (ignoreTransform) {
            return next.handle();
        }

        // 3. Si no, aplicamos la lógica de TaskGlass normal
        const response = httpContext.getResponse();
        const status = response.statusCode;
        const customCode = `TG_DL_${status}`;

        return next.handle().pipe(
            map((data) => {
                return ApiResponseBuilder.create<T>()
                    .code(customCode)
                    .message('Operation Successful')
                    .traceId(traceId) // Usamos el MISMO traceId
                    .data(data)
                    .build();
            }),
        );
    }
}