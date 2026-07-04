import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const RunIdParams = z.object({ runId: z.string() });

const LiveSessionResponse = z.object({
  sessionId: z.string(),
  wsUrl: z.string().url(),
  expiresAt: z.string().optional(),
});

const LiveDiagBody = z.object({
  sessionId: z.string(),
  event: z.enum(['open', 'close', 'error', 'reconnect']),
  code: z.number().optional(),
  reason: z.string().optional(),
  timestamp: z.string().optional(),
});

const LiveTurnBody = z.object({
  sessionId: z.string(),
  runId: z.string(),
  role: z.enum(['coach', 'user']),
  text: z.string(),
  timestamp: z.string(),
  kmMark: z.number().optional(),
});

const ChatBody = z.object({
  message: z.string(),
  runId: z.string().optional(),
  planId: z.string().optional(),
});

const CoachRuntimeConfig = z.object({
  checkInDistanceM: z.number(),
  cueIntervalMs: z.number(),
  cooldownMs: z.number(),
  rotation: z.array(z.string()),
});

registry.registerPath({
  method: 'post',
  path: '/v1/coach/live-session',
  tags: ['coach'],
  summary: 'Cria sessão Live (Gemini Live via s6-ai). App conecta no WS retornado.',
  responses: {
    200: { description: 'Sessão criada', content: { 'application/json': { schema: LiveSessionResponse } } },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (coachVoiceDuringRun)' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/coach/live-diag',
  tags: ['coach'],
  summary: 'Beacon de diagnóstico da sessão Live (open/close/error/reconnect)',
  request: { body: { content: { 'application/json': { schema: LiveDiagBody } }, required: true } },
  responses: { 204: { description: 'OK' }, 401: { description: 'Token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/coach/live-turn',
  tags: ['coach'],
  summary: 'Persiste turno da sessão Live (auditoria + replay)',
  request: { body: { content: { 'application/json': { schema: LiveTurnBody } }, required: true } },
  responses: {
    204: { description: 'OK' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (coachVoiceDuringRun)' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/coach/chat',
  tags: ['coach'],
  summary: 'Chat texto com coach IA',
  request: { body: { content: { 'application/json': { schema: ChatBody } }, required: true } },
  responses: {
    200: { description: 'Resposta do coach' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (coachChat)' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/coach/report/{runId}',
  tags: ['coach'],
  summary: 'Report enriquecido da corrida (base + IA)',
  request: { params: RunIdParams },
  responses: {
    200: { description: 'Report' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (weeklyReports)' },
    404: { description: 'Report não existe' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/coach/report/{runId}/generate',
  tags: ['coach'],
  summary: 'Gera report enriquecido (LLM)',
  request: { params: RunIdParams },
  responses: {
    200: { description: 'Gerado' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/coach/messages/{runId}',
  tags: ['coach'],
  summary: 'Mensagens do coach na corrida (Live histórico)',
  request: { params: RunIdParams },
  responses: {
    200: { description: 'Lista de turnos' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (coachVoiceDuringRun)' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/coach/period-analysis',
  tags: ['coach'],
  summary: 'Análise consolidada de período (semana/mês)',
  responses: {
    200: { description: 'Análise' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (weeklyReports)' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/coach/runtime-config',
  tags: ['coach'],
  summary: 'Config runtime do coach (intervalos, cooldowns, rotação Live)',
  responses: {
    200: { description: 'Config', content: { 'application/json': { schema: CoachRuntimeConfig } } },
    401: { description: 'Token inválido' },
  },
});
