import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { AppConfig } from './app.config.js';

export function setupSwagger(app: INestApplication, config: AppConfig): void {
  if (!config.swaggerEnabled) {
    return;
  }

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Restaurant POS & Management System API')
    .setDescription('Enterprise REST API documentation for the Restaurant POS & Management System.')
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        in: 'header',
        description: 'Enter JWT access token',
      },
      'access-token',
    )
    .addTag('System', 'Core service endpoints')
    .addTag('Health', 'Application and database health check endpoints')
    .addTag('Authentication', 'Login, token rotation, logout, and password recovery')
    .addTag('Users', 'User management, status control, role & outlet access assignment')
    .addTag('Businesses', 'Business management, business settings, and business user membership')
    .addTag('Outlets', 'Outlet management, outlet settings, and outlet user assignments')
    .addTag('Dashboard', 'Dashboard summary, sales, order, revenue, and outlet analytics')
    .addTag(
      'Menu',
      'Categories, items, variants, modifiers, combos, channels, outlet menus, pricing, availability, import/export, versioning & publishing',
    )
    .addTag('Roles', 'Dynamic RBAC role management and permission mapping')
    .addTag('Permissions', 'Granular permission catalog management')
    .build();

  const documentFactory = () => SwaggerModule.createDocument(app, swaggerConfig);

  SwaggerModule.setup('api/docs', app, documentFactory, {
    swaggerOptions: {
      persistAuthorization: true,
    },
    customSiteTitle: 'Restaurant POS API Docs',
  });
}
