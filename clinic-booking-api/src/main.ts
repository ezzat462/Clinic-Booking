import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Reject requests that fail DTO validation (400) instead of letting bad
  // data reach the services.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );
  app.enableCors();

  // Doctor verification documents (syndicate license, degree, national ID
  // scans) are stored under uploads/ and served here so admins can open
  // them from the review queue. The files themselves are only linked from
  // the admin panel — they are never listed publicly.
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads/' });

  const config = new DocumentBuilder()
    .setTitle('Clinic Booking API')
    .setDescription(
      'NestJS + PostgreSQL clinic appointment booking API: doctors, weekly schedules, bookable time slots, appointments with double-booking protection, and doctor reviews.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`API running on http://localhost:${port} — docs at /api/docs`);
}
bootstrap();
