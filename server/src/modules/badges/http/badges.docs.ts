import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const BadgeIdParams = z.object({ id: z.string() });

const BadgeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  iconUrl: z.string().optional(),
  tier: z.string().optional(),
  progress: z.number().optional(),
  target: z.number().optional(),
  earnedAt: z.string().optional(),
});

registry.registerPath({
  method: 'get',
  path: '/v1/badges/me',
  tags: ['badges'],
  summary: 'Badges do usuário',
  responses: {
    200: {
      description: 'Lista',
      content: { 'application/json': { schema: z.object({ badges: z.array(BadgeSchema) }) } },
    },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/badges/recent-unseen',
  tags: ['badges'],
  summary: 'Badges conquistadas ainda não vistas',
  responses: {
    200: { description: 'Lista' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/badges/next',
  tags: ['badges'],
  summary: 'Próximas badges (progresso ativo)',
  responses: {
    200: { description: 'Lista' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/badges/catalog',
  tags: ['badges'],
  summary: 'Catálogo completo',
  responses: {
    200: { description: 'Catálogo' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/badges/{id}/mark-seen',
  tags: ['badges'],
  summary: 'Marca badge como visualizada (some do recent-unseen)',
  request: { params: BadgeIdParams },
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/badges/{id}/share',
  tags: ['badges'],
  summary: 'Registra evento de share (tracking)',
  request: { params: BadgeIdParams },
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});
