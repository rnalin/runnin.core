import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

// Schemas — reflex fielmente o que os controllers retornam. Se o controller
// evoluir, este arquivo evolui junto (docs != source of truth do runtime).

const UserProfileSchema = z.object({
  id: z.string(),
  email: z.string().email().optional(),
  displayName: z.string().optional(),
  createdAt: z.string(),
  onboardingCompleted: z.boolean().optional(),
  subscription: z.object({
    status: z.enum(['free', 'trial', 'premium', 'cancelled']),
    tier: z.string().optional(),
    trialEndsAt: z.string().optional(),
  }).optional(),
  location: z.object({
    lat: z.number(),
    lng: z.number(),
    city: z.string().optional(),
  }).optional(),
});

const OnboardingSchema = z.object({
  goal: z.enum(['weight_loss', 'endurance', 'race_prep', 'general_fitness']),
  weeklyFrequency: z.number().int().min(1).max(7),
  runningExperience: z.enum(['beginner', 'intermediate', 'advanced']),
  raceDate: z.string().optional(),
  raceDistanceKm: z.number().optional(),
});

const LocationSchema = z.object({
  lat: z.number(),
  lng: z.number(),
});

const PatchMeSchema = z.object({
  displayName: z.string().optional(),
  weeklyFrequency: z.number().int().min(1).max(7).optional(),
  goal: z.string().optional(),
});

registry.registerPath({
  method: 'get',
  path: '/v1/users/me',
  tags: ['users'],
  summary: 'Perfil do usuário autenticado',
  responses: {
    200: { description: 'Perfil', content: { 'application/json': { schema: UserProfileSchema } } },
    401: { description: 'Token ausente/inválido' },
    404: { description: 'Usuário não provisionado — chamar POST /provision' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/users/provision',
  tags: ['users'],
  summary: 'Cria/atualiza doc do usuário no Firestore após signup Firebase',
  responses: {
    200: { description: 'Provisionado', content: { 'application/json': { schema: UserProfileSchema } } },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/v1/users/me',
  tags: ['users'],
  summary: 'Atualiza campos do perfil',
  request: {
    body: { content: { 'application/json': { schema: PatchMeSchema } }, required: true },
  },
  responses: {
    200: { description: 'Atualizado', content: { 'application/json': { schema: UserProfileSchema } } },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'delete',
  path: '/v1/users/me',
  tags: ['users'],
  summary: 'Delete de conta (GDPR/LGPD)',
  responses: {
    204: { description: 'Conta apagada' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/users/onboarding',
  tags: ['users'],
  summary: 'Salva respostas do onboarding',
  request: {
    body: { content: { 'application/json': { schema: OnboardingSchema } }, required: true },
  },
  responses: {
    200: { description: 'Onboarding salvo', content: { 'application/json': { schema: UserProfileSchema } } },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/users/me/trial',
  tags: ['users'],
  summary: 'Ativa trial premium (7 dias)',
  responses: {
    200: { description: 'Trial ativado', content: { 'application/json': { schema: UserProfileSchema } } },
    401: { description: 'Token inválido' },
    409: { description: 'Trial já usado ou usuário já premium' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/users/me/location',
  tags: ['users'],
  summary: 'Atualiza última localização conhecida do usuário',
  request: {
    body: { content: { 'application/json': { schema: LocationSchema } }, required: true },
  },
  responses: {
    200: { description: 'Localização salva' },
    400: { description: 'Payload inválido' },
    401: { description: 'Token inválido' },
  },
});
