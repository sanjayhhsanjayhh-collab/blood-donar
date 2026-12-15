export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
}

export function parsePagination(pageRaw?: unknown, limitRaw?: unknown, maxLimit = 50): PaginationParams {
  const pageNum = Math.max(1, Number.parseInt(String(pageRaw ?? '1'), 10) || 1);
  const limitNum = Math.min(maxLimit, Math.max(1, Number.parseInt(String(limitRaw ?? '12'), 10) || 12));
  return {
    page: pageNum,
    limit: limitNum,
    offset: (pageNum - 1) * limitNum,
  };
}

export function buildPaginationMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
