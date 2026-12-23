import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RefreshAt, refreshDelay } from "./RefreshAt";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const now = new Date("2026-12-23T20:59:00Z").getTime();

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("refreshDelay", () => {
  it("espera hasta el próximo cambio, con un segundo de margen", () => {
    expect(refreshDelay(["2026-12-23T22:00:00Z", "2026-12-23T20:00:00Z", "2026-12-23T21:00:00Z"], now)).toBe(61_000);
  });

  it("si es antes, vuelve a leer cada tanto", () => {
    expect(refreshDelay(["2026-12-23T22:00:00Z"], now, 300_000)).toBe(300_000);
    expect(refreshDelay([], now, 300_000)).toBe(300_000);
  });

  it("sin cambios por delante ni lectura periódica, no espera nada", () => {
    expect(refreshDelay(["2026-12-23T20:00:00Z"], now)).toBeUndefined();
  });
});

describe("RefreshAt", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    refresh.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    setVisibility("visible");
  });

  it("vuelve a leer la página cuando llega la hora del cambio", () => {
    render(<RefreshAt at={["2026-12-23T21:00:00Z"]} />);
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1_000));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("vuelve a leerla cada tanto, también después de la primera vez", () => {
    render(<RefreshAt at={[]} everyMs={300_000} />);
    act(() => vi.advanceTimersByTime(300_000));
    act(() => vi.advanceTimersByTime(300_000));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("no vuelve a programarla si llegan las mismas fechas en otro arreglo", () => {
    const { rerender } = render(<RefreshAt at={["2026-12-23T21:00:00Z"]} />);
    rerender(<RefreshAt at={["2026-12-23T21:00:00Z"]} />);
    act(() => vi.advanceTimersByTime(61_000));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("con la pestaña oculta no pide la página: la lee al volver, una sola vez", () => {
    render(<RefreshAt at={["2026-12-23T21:00:00Z"]} />);
    setVisibility("hidden");
    act(() => vi.advanceTimersByTime(61_000));
    expect(refresh).not.toHaveBeenCalled();
    act(() => setVisibility("visible"));
    expect(refresh).toHaveBeenCalledOnce();
    act(() => setVisibility("hidden"));
    act(() => setVisibility("visible"));
    expect(refresh).toHaveBeenCalledOnce();
  });
});
