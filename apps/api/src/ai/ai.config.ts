import { z } from 'zod';

export const aiConfigSchema = z
  .object({
    AI_API_KEY: z.string().trim().min(1),
    AI_BASE_URL: z.string().trim().url(),
    AI_MODEL: z.string().trim().min(1),
    AI_PROVIDER_NAME: z.string().trim().min(1),
    AI_REASONING_EFFORT: z.enum([
      'none',
      'low',
      'medium',
      'high',
      'xhigh',
      'max',
    ]),
  })
  .strict();

export type AiConfig = z.infer<typeof aiConfigSchema>;
