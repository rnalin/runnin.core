import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const AggregateQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  granularity: z.enum(['day', 'week', 'month']).optional(),
});

const BreakdownQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  by: z.enum(['zone', 'terrain', 'type']).optional(),
});

registry.registerPath({
  method: 'get',
  path: '/v1/stats/aggregate',
  tags: ['stats'],
  summary: 'Agregado de distância/tempo/pace por período',
  request: { query: AggregateQuery },
  responses: {
    200: { description: 'Agregado' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/stats/breakdown',
  tags: ['stats'],
  summary: 'Breakdown por dimensão (zona, terreno, tipo)',
  request: { query: BreakdownQuery },
  responses: {
    200: { description: 'Breakdown' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/stats/totals',
  tags: ['stats'],
  summary: 'Totais lifetime (km, tempo, corridas)',
  responses: {
    200: { description: 'Totais' },
    401: { description: 'Token inválido' },
  },
});
