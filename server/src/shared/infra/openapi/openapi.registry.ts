import { OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';

// Registry único que os módulos usam pra publicar seus paths/schemas.
// Cada módulo pode importar isto e chamar registry.registerPath(...) durante
// bootstrap, ou chamar uma função por-módulo de docs (padrão adotado aqui).
export const registry = new OpenAPIRegistry();

// Security scheme padrão (Firebase ID token via Bearer). Um único bearerAuth
// pra todos os endpoints; middlewares específicos (cronToken, internalToken)
// documentam seu próprio scheme quando cabível.
export const bearerAuth = registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'Firebase ID token (JWT)',
  description:
    'Firebase Authentication ID token. Header: `Authorization: Bearer <idToken>`. ' +
    'O middleware authMiddleware valida via firebase-admin e injeta `req.user`.',
});

export function buildOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);
  return generator.generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'Runnin API',
      version: '1.0.0',
      description:
        'API do Runnin (backend Cloud Run em runnin-api). Auth via Firebase ID token; ' +
        'a maioria dos endpoints exige `Authorization: Bearer <token>`. ' +
        'O microsserviço s6-ai (IA/Live) é acessado via proxy autenticado em `/v1/live/*`.',
      contact: { name: 'S6lab', url: 'https://github.com/S6lab/runnin.server' },
    },
    servers: [
      { url: 'https://runnin-api-rogiz7losq-rj.a.run.app', description: 'Production' },
      { url: 'https://runnin-api-staging-rogiz7losq-rj.a.run.app', description: 'Staging' },
      { url: 'http://localhost:8080', description: 'Local dev (npm run dev)' },
    ],
    security: [{ bearerAuth: [] }],
  });
}
