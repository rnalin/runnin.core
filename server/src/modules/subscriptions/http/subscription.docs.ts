import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const PlanCatalogItem = z.object({
  id: z.string(),
  name: z.string(),
  priceCents: z.number(),
  currency: z.string(),
  intervalDays: z.number(),
  features: z.array(z.string()),
});

const MySubscription = z.object({
  status: z.enum(['free', 'trial', 'premium', 'cancelled']),
  planId: z.string().optional(),
  trialEndsAt: z.string().optional(),
  renewsAt: z.string().optional(),
});

const BenefitItem = z.object({
  id: z.string(),
  title: z.string(),
  partner: z.string(),
  ctaUrl: z.string().optional(),
  activatedAt: z.string().optional(),
});

const IngestBenefitBody = z.object({
  partner: z.string(),
  title: z.string(),
  ctaUrl: z.string().optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

registry.registerPath({
  method: 'get',
  path: '/v1/subscriptions/plans',
  tags: ['subscriptions'],
  summary: 'Catálogo de planos (público — usado pela paywall)',
  security: [],
  responses: {
    200: {
      description: 'Catálogo',
      content: { 'application/json': { schema: z.object({ plans: z.array(PlanCatalogItem) }) } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/subscriptions/me',
  tags: ['subscriptions'],
  summary: 'Assinatura atual do usuário (status + features)',
  responses: {
    200: { description: 'Assinatura', content: { 'application/json': { schema: MySubscription } } },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/subscriptions/benefits',
  tags: ['subscriptions'],
  summary: 'Benefícios de parceiro disponíveis',
  responses: {
    200: {
      description: 'Lista',
      content: { 'application/json': { schema: z.object({ benefits: z.array(BenefitItem) }) } },
    },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/subscriptions/benefits/{id}/activate',
  tags: ['subscriptions'],
  summary: 'Ativa benefício (retorna CTA/código)',
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: 'Ativado' },
    401: { description: 'Token inválido' },
    404: { description: 'Benefício não existe' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/subscriptions/benefits',
  tags: ['subscriptions'],
  summary: 'Ingesta benefício (stub — vira webhook autenticado por parceiro)',
  request: { body: { content: { 'application/json': { schema: IngestBenefitBody } }, required: true } },
  responses: {
    201: { description: 'Criado' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/subscriptions/seed',
  tags: ['subscriptions'],
  summary: 'Seed idempotente do catálogo (bootstrap)',
  security: [],
  responses: { 200: { description: 'OK' } },
});
