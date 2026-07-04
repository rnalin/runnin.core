import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const CurrentWeatherQuery = z.object({
  lat: z.string(),
  lng: z.string(),
});

const WeatherResponse = z.object({
  tempC: z.number(),
  humidity: z.number(),
  windKph: z.number(),
  description: z.string(),
  fetchedAt: z.string(),
});

registry.registerPath({
  method: 'get',
  path: '/v1/weather/current',
  tags: ['weather'],
  summary: 'Clima atual na coordenada (?lat&lng)',
  request: { query: CurrentWeatherQuery },
  responses: {
    200: { description: 'Clima', content: { 'application/json': { schema: WeatherResponse } } },
    400: { description: 'lat/lng ausentes' },
    401: { description: 'Token inválido' },
  },
});
