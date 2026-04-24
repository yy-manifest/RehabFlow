/**
 * Common Validation Schemas — Pagination, search, date ranges
 */
import { z } from 'zod';

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const searchSchema = z.object({
  search: z.string().max(200).optional(),
  ...paginationSchema.shape,
});

export const dateRangeSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD format'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD format'),
}).refine(
  (data) => new Date(data.endDate) >= new Date(data.startDate),
  { message: 'endDate must be on or after startDate' }
);

export const uuidParamSchema = z.object({
  id: z.string().uuid('Valid UUID required'),
});

/** Timestamp validation — ISO 8601 */
export const timestampSchema = z.string().datetime({ message: 'Valid ISO 8601 datetime required' });

/** Sort direction */
export const sortSchema = z.object({
  sortBy: z.string().max(50).optional(),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
export type SearchInput = z.infer<typeof searchSchema>;
export type DateRangeInput = z.infer<typeof dateRangeSchema>;
