import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

// Schemas simplificados dos payloads/respostas principais. Mantém a doc útil
// (sabe-se o shape) sem tentar duplicar toda a árvore rica de Plan.

const PlanSummarySchema = z.object({
  id: z.string(),
  userId: z.string(),
  createdAt: z.string(),
  startDate: z.string(),
  raceDate: z.string().optional(),
  weeklyFrequency: z.number().int(),
  weeks: z.array(z.unknown()),
  adjustedWeeks: z.array(z.unknown()).optional(),
  revisions: z.array(z.unknown()).optional(),
});

const GeneratePlanRequestSchema = z.object({
  goal: z.enum(['weight_loss', 'endurance', 'race_prep', 'general_fitness']),
  weeklyFrequency: z.number().int().min(1).max(7),
  raceDate: z.string().optional(),
  raceDistanceKm: z.number().optional(),
  runningExperience: z.enum(['beginner', 'intermediate', 'advanced']),
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/current',
  tags: ['plans'],
  summary: 'Retorna o plano ativo do usuário (freemium retorna vazio)',
  responses: {
    200: {
      description: 'Plano atual (pode ser {})',
      content: { 'application/json': { schema: PlanSummarySchema.partial() } },
    },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/{id}',
  tags: ['plans'],
  summary: 'Detalha um plano por id',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: PlanSummarySchema } } },
    401: { description: 'Token inválido' },
    404: { description: 'Plano não existe' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/admissibility-config',
  tags: ['plans'],
  summary: 'Regras de admissibilidade (frequência, distâncias, cadência)',
  responses: {
    200: { description: 'Config' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/knowledge/corpus',
  tags: ['plans'],
  summary: 'Corpus RAG (regras de treino, hidratação, nutrição)',
  responses: {
    200: { description: 'Documento com corpus atual' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/plans/generate',
  tags: ['plans'],
  summary: 'Gera novo plano via LLM (premium)',
  request: {
    body: { content: { 'application/json': { schema: GeneratePlanRequestSchema } }, required: true },
  },
  responses: {
    200: { description: 'Plano gerado', content: { 'application/json': { schema: PlanSummarySchema } } },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated — não premium' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/plans/{id}/request-revision',
  tags: ['plans'],
  summary: 'Solicita revisão semanal do plano (premium; caminho A)',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Revisão aplicada' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated — não premium' },
    404: { description: 'Plano não existe' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/{id}/revisions',
  tags: ['plans'],
  summary: 'Histórico de revisões do plano',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Lista de revisões' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/{id}/revisions/{revisionId}',
  tags: ['plans'],
  summary: 'Detalha uma revisão específica',
  request: {
    params: z.object({ id: z.string(), revisionId: z.string() }),
  },
  responses: {
    200: { description: 'Revisão' },
    401: { description: 'Token inválido' },
    404: { description: 'Revisão não existe' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/{id}/weekly-reports',
  tags: ['plans'],
  summary: 'Lista relatórios semanais do plano',
  request: { params: z.object({ id: z.string() }) },
  responses: { 200: { description: 'Lista' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/{id}/weekly-reports/{weekNumber}',
  tags: ['plans'],
  summary: 'Detalha um relatório semanal',
  request: {
    params: z.object({ id: z.string(), weekNumber: z.string() }),
  },
  responses: {
    200: { description: 'Relatório' },
    401: { description: 'Token inválido' },
    404: { description: 'Relatório não existe' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/plans/{id}/weekly-reports/{weekNumber}/generate',
  tags: ['plans'],
  summary: 'Gera relatório semanal enriquecido (premium)',
  request: {
    params: z.object({ id: z.string(), weekNumber: z.string() }),
  },
  responses: {
    200: { description: 'Relatório gerado' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/{id}/checkpoints',
  tags: ['plans'],
  summary: 'Lista checkpoints semanais',
  request: { params: z.object({ id: z.string() }) },
  responses: { 200: { description: 'Lista' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/plans/{id}/checkpoints/{weekNumber}',
  tags: ['plans'],
  summary: 'Detalha um checkpoint',
  request: {
    params: z.object({ id: z.string(), weekNumber: z.string() }),
  },
  responses: {
    200: { description: 'Checkpoint' },
    401: { description: 'Token inválido' },
    404: { description: 'Checkpoint não existe' },
  },
});
