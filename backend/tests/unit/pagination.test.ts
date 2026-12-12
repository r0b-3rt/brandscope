import { describe, expect, it } from "vitest";
import { pageMeta, paginationSchema, toSkip } from "../../src/core/utils/pagination.js";

describe("paginare", () => {
  it("implicit 20, maxim 100", () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationSchema.parse({ page: "3", limit: "50" })).toEqual({ page: 3, limit: 50 });
    expect(paginationSchema.safeParse({ limit: "101" }).success).toBe(false);
    expect(paginationSchema.safeParse({ page: "0" }).success).toBe(false);
  });

  it("calculează skip și numărul de pagini", () => {
    expect(toSkip({ page: 3, limit: 20 })).toBe(40);
    expect(pageMeta({ page: 1, limit: 20 }, 41)).toEqual({ page: 1, limit: 20, total: 41, pages: 3 });
    expect(pageMeta({ page: 1, limit: 20 }, 0).pages).toBe(1);
  });
});
