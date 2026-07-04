import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const CronAuth = [{ cronToken: [] }];

// Reutiliza o mesmo bearerAuth global; cronTokenMiddleware é um scheme separado.
registry.registerComponent('securitySchemes', 'cronToken', {
  type: 'apiKey',
  in: 'header',
  name: 'X-Cron-Token',
  description:
    'Token compartilhado com Cloud Scheduler (Secret Manager cron-token / cron-token-prod). ' +
    'Usado por endpoints que rodam em cron ou bootstrap sem ID token de usuário.',
});

const NotificationSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
  read: z.boolean(),
  createdAt: z.string(),
  dismissedAt: z.string().optional(),
});

const DeviceRegistration = z.object({
  fcmToken: z.string(),
  platform: z.enum(['ios', 'android', 'web']),
  apnsToken: z.string().optional(),
});

registry.registerPath({
  method: 'get',
  path: '/v1/notifications',
  tags: ['notifications'],
  summary: 'Lista notificações do usuário',
  responses: {
    200: {
      description: 'Lista',
      content: { 'application/json': { schema: z.object({ notifications: z.array(NotificationSchema) }) } },
    },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/notifications/clear',
  tags: ['notifications'],
  summary: 'Descarta todas as notificações',
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/notifications/{id}/dismiss',
  tags: ['notifications'],
  summary: 'Descarta uma notificação',
  request: { params: z.object({ id: z.string() }) },
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/notifications/{id}/read',
  tags: ['notifications'],
  summary: 'Marca notificação como lida',
  request: { params: z.object({ id: z.string() }) },
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/notifications/devices',
  tags: ['notifications'],
  summary: 'Registra device (FCM/APNs) pra push',
  request: { body: { content: { 'application/json': { schema: DeviceRegistration } }, required: true } },
  responses: {
    204: { description: 'OK' },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/notifications/ensure-daily',
  tags: ['notifications', 'cron'],
  summary: 'Cron: garante notificações diárias (X-Cron-Token)',
  security: CronAuth,
  responses: { 204: { description: 'OK' }, 401: { description: 'Cron token inválido' } },
});
