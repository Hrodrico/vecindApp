import { describe, expect, it } from "vitest";
import { pageCount, parsePage } from "./pagination";

describe("paginación", () => {
  it("calcula cuántas páginas hay (al menos una)", () => {
    expect(pageCount(0, 6)).toBe(1);
    expect(pageCount(6, 6)).toBe(1);
    expect(pageCount(7, 6)).toBe(2);
  });

  it("lee la página de la URL y la acota a las que existen", () => {
    expect(parsePage(undefined, 3)).toBe(1);
    expect(parsePage("2", 3)).toBe(2);
    expect(parsePage("9", 3)).toBe(3);
    expect(parsePage("0", 3)).toBe(1);
    expect(parsePage("abc", 3)).toBe(1);
    expect(parsePage(["2", "3"], 3)).toBe(1);
  });
});
