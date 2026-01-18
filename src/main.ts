import { NestFactory, Reflector } from '@nestjs/core'; // <--- Importar Reflector
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { VersioningType, ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  app.enableCors();

  // --- CAMBIO AQUÍ ---
  // Pasamos 'new Reflector()' al constructor del interceptor
  app.useGlobalInterceptors(new TransformInterceptor(new Reflector()));

  const config = new DocumentBuilder()
    .setTitle('Video Downloader API')
    .setVersion('1.0')
    .addTag('Downloader')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(3001);
  console.log('Swagger disponible en: http://localhost:3001/docs');
}
bootstrap();