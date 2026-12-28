import { describe, expect, it } from "vitest";
import { productYear } from "./product";

describe("productYear", () => {
  it("parte en 2027 y después sigue el año en curso", () => {
    expect(productYear("2026-12-28")).toBe(2027);
    expect(productYear("2027-06-01")).toBe(2027);
    expect(productYear("2028-01-01")).toBe(2028);
  });
});
