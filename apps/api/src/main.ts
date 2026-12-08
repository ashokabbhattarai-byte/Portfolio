import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
  });

  const config = app.get(ConfigService);
  const port = Number(config.get<string>('API_PORT') ?? 4000);
  const webUrl = config.get<string>('WEB_URL') ?? 'http://localhost:3000';
  const isProd = config.get<string>('NODE_ENV') === 'production';

  const httpAdapter = app.getHttpAdapter().getInstance() as {
    set?: (key: string, val: unknown) => void;
  };
  httpAdapter.set?.('trust proxy', isProd ? 1 : false);

  app.use(helmet());
  app.use(compression({ level: 6, threshold: 512 }));
  app.use(cookieParser());
  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const origins = isProd
    ? [webUrl]
    : [...new Set([webUrl, 'http://localhost:3000'])];
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Authorization'],
  });

  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`API listening on http://localhost:${port}/api`);
}

void bootstrap();
