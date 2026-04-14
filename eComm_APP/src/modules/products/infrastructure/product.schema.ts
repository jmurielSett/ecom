import { z } from 'zod';

export const createProductSchema = z.object({
  name: z.string().trim().min(1).max(255),
  slug: z.string().trim().min(1).max(255).regex(/^[a-z0-9-]+$/, 'Solo letras minúsculas, números y guiones'),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().trim().max(10000).nullable().optional(),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  basePrice: z.number().min(0),
  comparePrice: z.number().min(0).nullable().optional(),
  sku: z.string().trim().max(100).nullable().optional(),
  weightGrams: z.number().int().min(0).nullable().optional(),
});

export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  allowReviews: z.boolean().optional(),
});

export const productListSchema = z.object({
  categoryId: z.string().uuid().optional(),
  search: z.string().trim().max(100).optional(),
  isFeatured: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
});
