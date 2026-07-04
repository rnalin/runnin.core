import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

// ─── security ────────────────────────────────────────────────────────────
// Endpoints admin exigem bearer com claim `admin: true` (requireAdmin), com
// exceção dos bootstrap/cron/dev-login que usam X-Cron-Token. A tag `admin`
// concentra tudo pra facilitar navegação no Swagger UI.

const CronAuth = [{ cronToken: [] }];

// Idempotent registerComponent — cronToken já pode ter sido registrado por
// notification.docs; registerComponent aceita re-register mesma chave.
try {
  registry.registerComponent('securitySchemes', 'cronToken', {
    type: 'apiKey',
    in: 'header',
    name: 'X-Cron-Token',
    description: 'Token compartilhado com Cloud Scheduler pra rotas de bootstrap/cron.',
  });
} catch { /* já registrado por outro módulo */ }

// ─── schemas comuns ──────────────────────────────────────────────────────

const UserIdParams = z.object({ userId: z.string() });

const PromptPreviewBody = z.object({
  promptId: z.string(),
  variables: z.record(z.string(), z.unknown()).optional(),
});

const CreateUserBody = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  displayName: z.string().optional(),
  planId: z.string().optional(),
});

const PatchUserPlanBody = z.object({
  planId: z.string(),
});

const AdminClaimBody = z.object({
  email: z.string().email().optional(),
  phone: z.string().optional(),
  claim: z.boolean().optional(),
});

const DevLoginBody = z.object({
  email: z.string().email(),
  password: z.string(),
});

const DevLoginResponse = z.object({
  idToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.string(),
});

const DiagnoseUserQuery = z.object({
  userId: z.string(),
});

const DiagnoseUserBody = z.object({
  userId: z.string(),
});

const WeeklyProposalUserBody = z.object({
  userId: z.string(),
  dryRun: z.boolean().optional(),
});

const CoachRuntimeConfigBody = z.object({
  checkInDistanceM: z.number().optional(),
  cueIntervalMs: z.number().optional(),
  cooldownMs: z.number().optional(),
  rotation: z.array(z.string()).optional(),
});

const UsageQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  userId: z.string().optional(),
  limit: z.string().optional(),
});

// ─── bootstrap / cron (X-Cron-Token) ─────────────────────────────────────

registry.registerPath({
  method: 'post',
  path: '/v1/admin/tester/seed',
  tags: ['admin', 'cron'],
  summary: 'Seed idempotente de tester (bootstrap)',
  security: CronAuth,
  responses: { 200: { description: 'OK' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/diagnose/user',
  tags: ['admin', 'cron', 'diagnose'],
  summary: 'Diagnóstico de estado do usuário (plano, features, subs)',
  security: CronAuth,
  request: { query: DiagnoseUserQuery },
  responses: { 200: { description: 'Diagnóstico' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/diagnose/regenerate-plan',
  tags: ['admin', 'cron', 'diagnose'],
  summary: 'Força regeneração do plano do usuário',
  security: CronAuth,
  request: { body: { content: { 'application/json': { schema: DiagnoseUserBody } }, required: true } },
  responses: { 202: { description: 'Aceito' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/diagnose/reset-journey',
  tags: ['admin', 'cron', 'diagnose'],
  summary: 'Reset da journey do usuário (limpa plano, feedbacks, badges)',
  security: CronAuth,
  request: { body: { content: { 'application/json': { schema: DiagnoseUserBody } }, required: true } },
  responses: { 202: { description: 'Reset iniciado' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/diagnose/weekly-revise',
  tags: ['admin', 'cron', 'diagnose'],
  summary: 'Força revisão semanal do plano do usuário',
  security: CronAuth,
  request: { body: { content: { 'application/json': { schema: DiagnoseUserBody } }, required: true } },
  responses: { 202: { description: 'Iniciado' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/cron/weekly-proposals',
  tags: ['admin', 'cron'],
  summary: 'Cron domingo: gera propostas de revisão pra todos os users com plano ativo',
  security: CronAuth,
  responses: { 202: { description: 'Iniciado' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/cron/weekly-proposals/user',
  tags: ['admin', 'cron'],
  summary: 'Cron por-usuário: gera proposta pra 1 user (idempotente)',
  security: CronAuth,
  request: { body: { content: { 'application/json': { schema: WeeklyProposalUserBody } }, required: true } },
  responses: { 202: { description: 'Iniciado' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/users/admin-claim',
  tags: ['admin', 'cron'],
  summary: 'Seta/remove claim admin (aceita email ou phone E.164; usado no bootstrap)',
  security: CronAuth,
  request: { body: { content: { 'application/json': { schema: AdminClaimBody } }, required: true } },
  responses: { 200: { description: 'Aplicado' }, 401: { description: 'Cron token inválido' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/dev/login',
  tags: ['admin', 'cron', 'dev'],
  summary: 'Proxy pra Identity Toolkit signInWithPassword (idToken pra testes)',
  security: CronAuth,
  request: { body: { content: { 'application/json': { schema: DevLoginBody } }, required: true } },
  responses: {
    200: { description: 'idToken + refreshToken', content: { 'application/json': { schema: DevLoginResponse } } },
    401: { description: 'Cron token inválido / credenciais inválidas' },
  },
});

// ─── admin autenticado (requireAdmin) ────────────────────────────────────

registry.registerPath({
  method: 'post',
  path: '/v1/admin/prompts/preview',
  tags: ['admin', 'prompts'],
  summary: 'Preview do prompt renderizado com variáveis',
  request: { body: { content: { 'application/json': { schema: PromptPreviewBody } }, required: true } },
  responses: { 200: { description: 'Preview' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/prompts/defaults',
  tags: ['admin', 'prompts'],
  summary: 'Defaults dos prompts (source of truth)',
  responses: { 200: { description: 'Defaults' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/prompts/invalidate-cache',
  tags: ['admin', 'prompts'],
  summary: 'Invalida cache de prompts (força re-fetch do Firestore)',
  responses: { 204: { description: 'OK' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/users',
  tags: ['admin', 'users'],
  summary: 'Lista usuários (paginado)',
  responses: { 200: { description: 'Lista' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/users',
  tags: ['admin', 'users'],
  summary: 'Cria usuário (email + senha)',
  request: { body: { content: { 'application/json': { schema: CreateUserBody } }, required: true } },
  responses: {
    201: { description: 'Criado' },
    400: { description: 'Payload inválido' },
    403: { description: 'Não admin' },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/v1/admin/users/{userId}/plan',
  tags: ['admin', 'users'],
  summary: 'Muda planId do usuário',
  request: {
    params: UserIdParams,
    body: { content: { 'application/json': { schema: PatchUserPlanBody } }, required: true },
  },
  responses: { 200: { description: 'OK' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/users/{userId}/reset',
  tags: ['admin', 'users'],
  summary: 'Reset destrutivo dos dados do usuário',
  request: { params: UserIdParams },
  responses: { 202: { description: 'Iniciado' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/rag/status',
  tags: ['admin', 'rag'],
  summary: 'Status da coleção RAG (running-knowledge)',
  responses: { 200: { description: 'Status' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/rag/reindex',
  tags: ['admin', 'rag'],
  summary: 'Re-indexa corpus RAG (dispara embeddings + push Firestore)',
  responses: { 202: { description: 'Iniciado' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/rag/purge',
  tags: ['admin', 'rag'],
  summary: 'Purga coleção RAG (idempotente; usa antes de reindex full)',
  responses: { 200: { description: 'Purgado' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/roteiro-templates/defaults',
  tags: ['admin', 'roteiros'],
  summary: 'Defaults dos roteiros (source of truth)',
  responses: { 200: { description: 'Defaults' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/roteiro-templates/invalidate-cache',
  tags: ['admin', 'roteiros'],
  summary: 'Invalida cache de roteiros',
  responses: { 204: { description: 'OK' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'post',
  path: '/v1/admin/cron/weekly-proposals/trigger',
  tags: ['admin', 'cron'],
  summary: 'Dispara revisão semanal manualmente (admin panel)',
  responses: { 202: { description: 'Iniciado' }, 403: { description: 'Não admin' } },
});

// ─── registry endpoints (dynamic discovery) ──────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/v1/admin/prompts/registry',
  tags: ['admin', 'registry'],
  summary: 'Lista de prompts disponíveis (dynamic discovery)',
  responses: { 200: { description: 'Registry' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/coach-ai/moments',
  tags: ['admin', 'registry'],
  summary: 'Momentos do Coach AI (source of truth pro admin panel)',
  responses: { 200: { description: 'Lista' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/crons',
  tags: ['admin', 'registry'],
  summary: 'Lista de crons registrados (source of truth)',
  responses: { 200: { description: 'Lista' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/users/plans-catalog',
  tags: ['admin', 'registry'],
  summary: 'Catálogo de planos disponíveis pra atribuir a usuário',
  responses: { 200: { description: 'Lista' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/constants/plan-rules',
  tags: ['admin', 'registry'],
  summary: 'Constantes/regras de planos (source of truth)',
  responses: { 200: { description: 'Regras' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/wiring-status',
  tags: ['admin', 'registry'],
  summary: 'Diagnóstico de wiring do sistema (integrações externas)',
  responses: { 200: { description: 'Status' }, 403: { description: 'Não admin' } },
});

// ─── LLM usage / metrics ─────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/v1/admin/metrics/tech',
  tags: ['admin', 'metrics'],
  summary: 'Aba TECH: saúde, erros e custo LLM',
  responses: { 200: { description: 'Métricas' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/usage/tokens',
  tags: ['admin', 'metrics'],
  summary: 'Uso de tokens por modelo/use case (?from&to&userId?)',
  request: { query: UsageQuery },
  responses: { 200: { description: 'Uso' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/usage/top-users',
  tags: ['admin', 'metrics'],
  summary: 'Top usuários por gasto LLM (?from&to&limit)',
  request: { query: UsageQuery },
  responses: { 200: { description: 'Top' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/usage/system',
  tags: ['admin', 'metrics'],
  summary: 'Uso do sistema (crons sem userId)',
  request: { query: UsageQuery },
  responses: { 200: { description: 'Uso' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'get',
  path: '/v1/admin/usage/pricing',
  tags: ['admin', 'metrics'],
  summary: 'Tabela de pricing LLM (llm-pricing.ts)',
  responses: { 200: { description: 'Pricing' }, 403: { description: 'Não admin' } },
});

// ─── coach runtime config ────────────────────────────────────────────────

registry.registerPath({
  method: 'get',
  path: '/v1/admin/coach/runtime-config',
  tags: ['admin', 'coach'],
  summary: 'Runtime config do coach (override sobre defaults)',
  responses: { 200: { description: 'Config' }, 403: { description: 'Não admin' } },
});

registry.registerPath({
  method: 'patch',
  path: '/v1/admin/coach/runtime-config',
  tags: ['admin', 'coach'],
  summary: 'Atualiza runtime config (app_config/coach_runtime)',
  request: { body: { content: { 'application/json': { schema: CoachRuntimeConfigBody } }, required: true } },
  responses: {
    200: { description: 'Atualizado' },
    400: { description: 'Payload inválido' },
    403: { description: 'Não admin' },
  },
});
