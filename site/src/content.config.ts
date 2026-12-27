import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '**/*.md' }),
  schema: z.object({
    no: z.number().int().positive(),
    title: z.string(),
    summary: z.string(),
    stack: z.array(z.string()).min(1),
    source: z.object({ title: z.string(), url: z.url() }).optional(),
  }),
});

export const collections = { posts };
