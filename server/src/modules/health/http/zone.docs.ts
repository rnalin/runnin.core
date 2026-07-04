import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const ZonesResponse = z.object({
  hrMax: z.number(),
  restingHr: z.number().optional(),
  zones: z.array(z.object({
    zone: z.number().int().min(1).max(5),
    lowBpm: z.number(),
    highBpm: z.number(),
    label: z.string(),
  })),
});

registry.registerPath({
  method: 'get',
  path: '/v1/health/zones',
  tags: ['health-zones'],
  summary: 'Zonas de treino (FCmax/FCrepouso do usuário)',
  responses: {
    200: { description: 'Zonas', content: { 'application/json': { schema: ZonesResponse } } },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (healthZones)' },
  },
});
