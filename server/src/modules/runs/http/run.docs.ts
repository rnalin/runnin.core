import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const RunSchema = z.object({
  id: z.string(),
  userId: z.string(),
  startedAt: z.string(),
  endedAt: z.string().optional(),
  distanceKm: z.number(),
  durationSec: z.number(),
  avgPaceSecPerKm: z.number().optional(),
  planSessionId: z.string().optional(),
  freeRun: z.boolean().optional(),
  feedback: z.object({
    perceivedExertion: z.number().int().min(1).max(10).optional(),
    tags: z.array(z.string()).optional(),
    notes: z.string().optional(),
  }).optional(),
});

const GpsPointSchema = z.object({
  ts: z.number(),
  lat: z.number(),
  lng: z.number(),
  speedMps: z.number().optional(),
  altM: z.number().optional(),
});

const CreateRunSchema = z.object({
  startedAt: z.string(),
  planSessionId: z.string().optional(),
  freeRun: z.boolean().optional(),
});

const PatchGpsSchema = z.object({
  points: z.array(GpsPointSchema),
});

const PatchCompleteSchema = z.object({
  endedAt: z.string(),
  distanceKm: z.number(),
  durationSec: z.number(),
  avgPaceSecPerKm: z.number().optional(),
});

const PatchFeedbackSchema = z.object({
  perceivedExertion: z.number().int().min(1).max(10).optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

registry.registerPath({
  method: 'post',
  path: '/v1/runs',
  tags: ['runs'],
  summary: 'Inicia uma nova corrida',
  request: {
    body: { content: { 'application/json': { schema: CreateRunSchema } }, required: true },
  },
  responses: {
    201: { description: 'Corrida criada', content: { 'application/json': { schema: RunSchema } } },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/runs',
  tags: ['runs'],
  summary: 'Lista corridas do usuário',
  responses: {
    200: {
      description: 'Lista',
      content: { 'application/json': { schema: z.object({ runs: z.array(RunSchema) }) } },
    },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/runs/{id}',
  tags: ['runs'],
  summary: 'Detalha uma corrida',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: RunSchema } } },
    401: { description: 'Token inválido' },
    404: { description: 'Corrida não existe' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/runs/{id}/gps',
  tags: ['runs'],
  summary: 'Retorna pontos GPS da corrida',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: {
      description: 'GPS',
      content: { 'application/json': { schema: z.object({ points: z.array(GpsPointSchema) }) } },
    },
    401: { description: 'Token inválido' },
    404: { description: 'Corrida ou GPS não existe' },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/v1/runs/{id}/gps',
  tags: ['runs'],
  summary: 'Envia lote de pontos GPS (append)',
  request: {
    params: z.object({ id: z.string() }),
    body: { content: { 'application/json': { schema: PatchGpsSchema } }, required: true },
  },
  responses: {
    204: { description: 'OK' },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/v1/runs/{id}/complete',
  tags: ['runs'],
  summary: 'Marca corrida como concluída (fecha estatísticas)',
  request: {
    params: z.object({ id: z.string() }),
    body: { content: { 'application/json': { schema: PatchCompleteSchema } }, required: true },
  },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: RunSchema } } },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/v1/runs/{id}/feedback',
  tags: ['runs'],
  summary: 'Feedback subjetivo pós-corrida (chips + PSE + notas)',
  request: {
    params: z.object({ id: z.string() }),
    body: { content: { 'application/json': { schema: PatchFeedbackSchema } }, required: true },
  },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: RunSchema } } },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});
