import { normalizePaginatedResult } from '@/types/api.types.js';
import { describe, expect, it } from 'vitest';

describe('normalizePaginatedResult', () => {
  it('passes through nested { items, meta } pagination unchanged', () => {
    const nested = {
      items: [{ id: '1' }, { id: '2' }],
      meta: { total: 42, page: 2, limit: 20, totalPages: 3 },
    };

    expect(normalizePaginatedResult(nested)).toEqual(nested);
  });

  it('normalizes flat { items, total, page, limit } pagination into { items, meta }', () => {
    const flat = {
      items: [{ id: 'a' }, { id: 'b' }],
      total: 45,
      page: 2,
      limit: 20,
    };

    expect(normalizePaginatedResult(flat)).toEqual({
      items: [{ id: 'a' }, { id: 'b' }],
      meta: {
        total: 45,
        page: 2,
        limit: 20,
        totalPages: 3,
      },
    });
  });

  it('guards against limit <= 0 when computing totalPages', () => {
    const flatZeroLimit = {
      items: [],
      total: 0,
      page: 1,
      limit: 0,
    };

    expect(normalizePaginatedResult(flatZeroLimit).meta).toEqual({
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
  });
});
