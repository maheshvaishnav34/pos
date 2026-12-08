import { z } from 'zod';

const envSchema = z.object({
  VITE_APP_NAME: z.string().trim().min(1).default('Restaurant POS Admin'),
  VITE_API_BASE_URL: z.string().trim().min(1).default('/api/v1'),
  VITE_WS_URL: z.string().trim().min(1).default('http://localhost:3000'),
  VITE_BACKEND_DOCS_URL: z.string().trim().min(1).default('http://localhost:3000/api/docs'),
});

const parsed = envSchema.safeParse({
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME,
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_WS_URL: import.meta.env.VITE_WS_URL,
  VITE_BACKEND_DOCS_URL: import.meta.env.VITE_BACKEND_DOCS_URL,
});

if (!parsed.success) {
  console.error('Invalid Vite environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Failed to parse environment variables');
}

export const env = parsed.data;
