import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiDocument } from './openapi.registry';

// Registro dos docs dos módulos: cada módulo exporta uma função que registra
// paths no registry. Importar aqui garante ordem determinística no bootstrap.
import '@modules/users/http/user.docs';
import '@modules/plans/http/plan.docs';
import '@modules/plans/http/weekly-report-root.docs';
import '@modules/runs/http/run.docs';
import '@modules/coach/http/coach.docs';
import '@modules/notifications/http/notification.docs';
import '@modules/exams/http/exam.docs';
import '@modules/subscriptions/http/subscription.docs';
import '@modules/biometrics/http/biometric.docs';
import '@modules/stats/http/stats.docs';
import '@modules/weather/http/weather.docs';
import '@modules/badges/http/badges.docs';
import '@modules/health/http/zone.docs';
import '@modules/admin/http/admin.docs';
import './health.docs';

export const docsRouter = Router();

// Cache do documento — build só na 1ª request. Cheap o bastante pra rebuild
// se algum dia se quiser hot-reload; por ora estático é melhor.
let cachedDoc: ReturnType<typeof buildOpenApiDocument> | null = null;
function getDoc() {
  if (!cachedDoc) cachedDoc = buildOpenApiDocument();
  return cachedDoc;
}

// JSON puro pra ferramentas externas (Postman, Insomnia, code-gen).
docsRouter.get('/openapi.json', (_req, res) => {
  res.json(getDoc());
});

// UI navegável em /docs.
docsRouter.use('/docs', swaggerUi.serve, swaggerUi.setup(undefined, {
  swaggerOptions: {
    url: '/openapi.json',
    persistAuthorization: true,
  },
  customSiteTitle: 'Runnin API — Swagger UI',
}));
