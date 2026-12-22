import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePagedList } from "./usePagedList";

const items = Array.from({ length: 25 }, (_, i) => i + 1);

describe("usePagedList", () => {
  it("entrega la página elegida, acotada a las que existen", () => {
    const { result, rerender } = renderHook(({ list }) => usePagedList(list, 10), { initialProps: { list: items } });
    expect(result.current.shown).toEqual(items.slice(0, 10));
    expect(result.current.pagination.pageCount).toBe(3);

    act(() => result.current.pagination.onSelect(3));
    expect(result.current.shown).toEqual([21, 22, 23, 24, 25]);

    // * Si la lista se acorta (ej: se entregó una encomienda), queda en la última que existe.
    rerender({ list: items.slice(0, 15) });
    expect(result.current.pagination.page).toBe(2);
  });

  it("vuelve a la primera página si cambian el buscador o los filtros", () => {
    const { result, rerender } = renderHook(({ key }) => usePagedList(items, 10, key), {
      initialProps: { key: "" },
    });
    act(() => result.current.pagination.onSelect(2));
    expect(result.current.pagination.page).toBe(2);

    rerender({ key: "perro" });
    expect(result.current.pagination.page).toBe(1);
  });
});
