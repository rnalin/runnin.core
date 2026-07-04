import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const SampleSchema = z.object({
  type: z.string(),
  value: z.number(),
  unit: z.string(),
  timestamp: z.string(),
  source: z.string().optional(),
});

const IngestBody = z.object({
  samples: z.array(SampleSchema),
});

const SyncTelemetryBody = z.object({
  runId: z.string().optional(),
  device: z.string(),
  platform: z.enum(['ios', 'android']),
  byType: z.record(z.string(), z.number()),
  latencyMs: z.number().optional(),
  startedAt: z.string(),
  endedAt: z.string(),
});

const SyncPingBody = z.object({
  device: z.string(),
  platform: z.enum(['ios', 'android']),
  connected: z.boolean(),
  batteryPct: z.number().optional(),
  firmware: z.string().optional(),
});

const LatestByTypeParams = z.object({ type: z.string() });

registry.registerPath({
  method: 'post',
  path: '/v1/biometrics/samples',
  tags: ['biometrics'],
  summary: 'Ingesta samples (HR, HRV, SpO2, sleep, etc.) — 1 tipo por chamada',
  request: { body: { content: { 'application/json': { schema: IngestBody } }, required: true } },
  responses: {
    204: { description: 'OK' },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/biometrics/sync-telemetry',
  tags: ['biometrics'],
  summary: 'Telemetria de sync (contadores por tipo, latência) — não é BPM',
  request: { body: { content: { 'application/json': { schema: SyncTelemetryBody } }, required: true } },
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/biometrics/sync-ping',
  tags: ['biometrics'],
  summary: 'Ping de device (bateria, firmware, conectividade)',
  request: { body: { content: { 'application/json': { schema: SyncPingBody } }, required: true } },
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/biometrics/latest/{type}',
  tags: ['biometrics'],
  summary: 'Último sample por tipo',
  request: { params: LatestByTypeParams },
  responses: {
    200: { description: 'Sample', content: { 'application/json': { schema: SampleSchema } } },
    401: { description: 'Token inválido' },
    404: { description: 'Sem dados' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/biometrics/summary',
  tags: ['biometrics'],
  summary: 'Resumo agregado (últimos 7 dias por tipo)',
  responses: {
    200: { description: 'Resumo' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/biometrics/seed-test-user',
  tags: ['biometrics', 'admin'],
  summary: 'Admin: seed 7d de dados realistas pra user de teste',
  responses: {
    204: { description: 'OK' },
    401: { description: 'Token inválido' },
    403: { description: 'Não admin' },
  },
});
