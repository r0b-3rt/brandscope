import { z } from "zod";
import { PAGINATION } from "../../config/constants.js";

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGINATION.maxLimit).default(PAGINATION.defaultLimit),
});

export type Pagination = z.infer<typeof paginationSchema>;

export function toSkip({ page, limit }: Pagination): number {
  return (page - 1) * limit;
}

export function pageMeta({ page, limit }: Pagination, total: number) {
  return { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}
