import { z } from 'zod';
import { registry } from './openapi.registry';

const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
  timestamp: z.string(),
});

const LivenessSchema = z.object({
  alive: z.literal(true),
  timestamp: z.string(),
});

const ReadinessOkSchema = z.object({
  ready: z.literal(true),
  deps: z.object({
    firestore: z.object({ ok: z.boolean(), latencyMs: z.number() }),
  }),
  timestamp: z.string(),
});

const ReadinessFailSchema = z.object({
  ready: z.literal(false),
  error: z.string(),
  timestamp: z.string(),
});

registry.registerPath({
  method: 'get',
  path: '/health',
  tags: ['health'],
  summary: 'Health check simples (sem auth)',
  security: [],
  responses: {
    200: {
      description: 'Servidor no ar',
      content: { 'application/json': { schema: HealthResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/healthz',
  tags: ['health'],
  summary: 'Liveness probe — processo vivo (Cloud Run)',
  security: [],
  responses: {
    200: {
      description: 'Processo vivo',
      content: { 'application/json': { schema: LivenessSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/readyz',
  tags: ['health'],
  summary: 'Readiness probe — pronto pra servir (Firestore alcançável)',
  security: [],
  responses: {
    200: {
      description: 'Pronto',
      content: { 'application/json': { schema: ReadinessOkSchema } },
    },
    503: {
      description: 'Firestore indisponível',
      content: { 'application/json': { schema: ReadinessFailSchema } },
    },
  },
});
