import { z } from 'zod';

export const updateStoreSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  logoUrl: z.string().url().nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color hexadecimal inválido').nullable().optional(),
  secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color hexadecimal inválido').nullable().optional(),
  currency: z.string().length(3).toUpperCase().optional(),
  locale: z.string().min(2).max(10).optional(),
  customDomain: z.string().trim().toLowerCase().nullable().optional(),
});

export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;
