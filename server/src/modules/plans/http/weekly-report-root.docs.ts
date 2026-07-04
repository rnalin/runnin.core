import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

// Rotas top-level do weeklyReportRouter (montado em /v1/weekly-reports).
// Diferente de /v1/plans/:id/weekly-reports/*: aqui o server resolve o
// plano atual do user automaticamente — o app não precisa saber o planId.

const WeekStartParams = z.object({ weekStart: z.string() });

registry.registerPath({
  method: 'get',
  path: '/v1/weekly-reports',
  tags: ['weekly-reports'],
  summary: 'Lista relatórios semanais do plano atual do usuário',
  responses: {
    200: { description: 'Lista' },
    401: { description: 'Token inválido' },
    404: { description: 'Sem plano ativo' },
  },
});

registry.registerPath({
  method: 'get',
  path: '/v1/weekly-reports/{weekStart}',
  tags: ['weekly-reports'],
  summary: 'Relatório semanal por weekStart (ISO date)',
  request: { params: WeekStartParams },
  responses: {
    200: { description: 'Relatório' },
    401: { description: 'Token inválido' },
    404: { description: 'Relatório não existe' },
  },
});
