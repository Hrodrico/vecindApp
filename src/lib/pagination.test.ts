import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageCount, pageItems, pageSlice, parsePage } from "./pagination";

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

  it("entrega los elementos de cada página", () => {
    const items = [1, 2, 3, 4, 5];
    expect(pageSlice(items, 1, 2)).toEqual([1, 2]);
    expect(pageSlice(items, 3, 2)).toEqual([5]);
    expect(pageSlice(items, 4, 2)).toEqual([]);
  });

  it("las grillas van en múltiplos de 2 y de 3, para que ninguna fila quede coja", () => {
    expect(PAGE_SIZE.grid % 2).toBe(0);
    expect(PAGE_SIZE.grid % 3).toBe(0);
  });

  it("muestra todas las páginas hasta 5 y, desde 6, la primera, la actual y la última con saltos", () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(1, 25)).toEqual([1, 2, 3, "gap", 25]);
    expect(pageItems(3, 25)).toEqual([1, 2, 3, "gap", 25]);
    expect(pageItems(4, 25)).toEqual([1, "gap", 4, "gap", 25]);
    expect(pageItems(13, 25)).toEqual([1, "gap", 13, "gap", 25]);
    expect(pageItems(23, 25)).toEqual([1, "gap", 23, 24, 25]);
    expect(pageItems(25, 25)).toEqual([1, "gap", 23, 24, 25]);
    expect(pageItems(3, 6)).toEqual([1, 2, 3, "gap", 6]);
    expect(pageItems(4, 6)).toEqual([1, "gap", 4, 5, 6]);
  });

  it("la fila del paginador nunca pasa de 5 elementos, para que quepa en el celular", () => {
    for (let count = 1; count <= 40; count++)
      for (let page = 1; page <= count; page++) {
        const items = pageItems(page, count);
        expect(items.length).toBeLessThanOrEqual(5);
        expect(items).toContain(page);
        expect(items[0]).toBe(1);
        expect(items.at(-1)).toBe(count);
      }
  });
});
