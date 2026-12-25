import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORIES } from './categories';

const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '**/*.md' }),
  schema: z
    .object({
      category: z.enum(Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]),
      subject: z.string().optional(),
      no: z.number().int().positive(),
      title: z.string(),
      summary: z.string(),
      stack: z.array(z.string()).min(1),
      source: z.object({ title: z.string(), url: z.url() }).optional(),
    })
    .refine(({ category, source }) => (category === 'reviews') === !!source, '원문(source)은 reviews에만, 빠짐없이 적는다.'),
});

export const collections = { posts };
