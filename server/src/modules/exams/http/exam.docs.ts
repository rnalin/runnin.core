import { z } from 'zod';
import { registry } from '@shared/infra/openapi/openapi.registry';

const ExamSchema = z.object({
  id: z.string(),
  userId: z.string(),
  createdAt: z.string(),
  status: z.enum(['uploading', 'processing', 'done', 'failed']),
  originalFilename: z.string().optional(),
  storagePath: z.string().optional(),
  extractedText: z.string().optional(),
  extractedFields: z.record(z.string(), z.unknown()).optional(),
});

const UploadUrlRequest = z.object({
  filename: z.string(),
  contentType: z.string(),
});

const UploadUrlResponse = z.object({
  uploadUrl: z.string().url(),
  storagePath: z.string(),
  examId: z.string(),
});

const FinalizeExamBody = z.object({
  contentType: z.string().optional(),
});

registry.registerPath({
  method: 'get',
  path: '/v1/exams',
  tags: ['exams'],
  summary: 'Lista exames do usuário (freemium retorna vazio)',
  responses: {
    200: {
      description: 'Lista',
      content: { 'application/json': { schema: z.object({ exams: z.array(ExamSchema) }) } },
    },
    401: { description: 'Token inválido' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/exams/upload-url',
  tags: ['exams'],
  summary: 'Gera signed URL pra upload do PDF/imagem do exame',
  request: { body: { content: { 'application/json': { schema: UploadUrlRequest } }, required: true } },
  responses: {
    200: { description: 'URL', content: { 'application/json': { schema: UploadUrlResponse } } },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (examsOCR)' },
  },
});

registry.registerPath({
  method: 'post',
  path: '/v1/exams/{examId}/finalize',
  tags: ['exams'],
  summary: 'Finaliza upload — dispara OCR + extração via LLM',
  request: {
    params: z.object({ examId: z.string() }),
    body: { content: { 'application/json': { schema: FinalizeExamBody } }, required: false },
  },
  responses: {
    202: { description: 'Processando' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (examsOCR)' },
    404: { description: 'Exame não existe' },
  },
});

registry.registerPath({
  method: 'delete',
  path: '/v1/exams/{examId}',
  tags: ['exams'],
  summary: 'Deleta exame + arquivo em Storage',
  request: { params: z.object({ examId: z.string() }) },
  responses: {
    204: { description: 'OK' },
    401: { description: 'Token inválido' },
    402: { description: 'Feature gated (examsOCR)' },
    404: { description: 'Exame não existe' },
  },
});
