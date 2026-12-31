import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PasskeyQrPanel } from "./PasskeyQrPanel";

const ready = { status: "ready" as const, id: "r1", url: "https://app.test/huella/r1", seconds: 120 };

const props = (over: Partial<Parameters<typeof PasskeyQrPanel>[0]> = {}) => ({
  conciergeId: "c1",
  name: "Ana Soto",
  purpose: "verify" as const,
  start: vi.fn().mockResolvedValue(ready),
  poll: vi.fn().mockResolvedValue({ status: "pending" }),
  pollMs: 2000,
  ...over,
});

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  vi.useRealTimers();
  setVisibility("visible");
});

describe("PasskeyQrPanel", () => {
  it("muestra el QR con el enlace y cuánto falta para que venza", async () => {
    render(<PasskeyQrPanel {...props()} />);
    const qr = await screen.findByRole("img", { name: "QR para identificarte: Ana Soto" });
    expect(qr).toHaveAttribute("data-code", ready.url);
    expect(screen.getByText(/vence en/)).toHaveTextContent("2:00");
    expect(screen.queryByRole("link", { name: /modo demo/ })).not.toBeInTheDocument();
  });

  it("pregunta cada tanto si llegó la huella y, vencido, ofrece otro QR", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const poll = vi.fn().mockResolvedValueOnce({ status: "pending" }).mockResolvedValue({ status: "expired" });
    const start = vi.fn().mockResolvedValue(ready);
    render(<PasskeyQrPanel {...props({ poll, start })} />);
    await screen.findByRole("img", { name: /QR para identificarte/ });
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(poll).toHaveBeenCalledWith("r1");
    expect(await screen.findByText(/El QR venció/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Generar otro QR" }));
    expect(await screen.findByRole("img", { name: /QR para identificarte/ })).toBeInTheDocument();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("con la pestaña oculta no pregunta y, al volver, pregunta de inmediato", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const poll = vi.fn().mockResolvedValue({ status: "pending" });
    render(<PasskeyQrPanel {...props({ poll })} />);
    await screen.findByRole("img", { name: /QR para identificarte/ });
    act(() => setVisibility("hidden"));
    await act(() => vi.advanceTimersByTimeAsync(6100));
    expect(poll).not.toHaveBeenCalled();
    await act(async () => setVisibility("visible"));
    expect(poll).toHaveBeenCalledOnce();
  });

  it("muestra el error de la caseta (ej: la huella se apagó) y en el modo demo, el enlace", async () => {
    const { unmount } = render(
      <PasskeyQrPanel
        {...props({
          start: vi.fn().mockResolvedValue({ status: "error", message: "La huella está apagada: usa tu PIN." }),
        })}
      />,
    );
    expect(await screen.findByText("La huella está apagada: usa tu PIN.")).toBeInTheDocument();
    unmount();
    render(<PasskeyQrPanel {...props({ purpose: "register", showLink: true })} />);
    expect(await screen.findByRole("img", { name: "QR para registrar tu huella: Ana Soto" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /modo demo/ })).toHaveAttribute("href", ready.url);
  });

  it("anuncia cada paso una vez: la cuenta regresiva se ve, pero no se anuncia cada segundo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<PasskeyQrPanel {...props({ start: vi.fn().mockResolvedValue({ ...ready, seconds: 5 }) })} />);
    await screen.findByRole("img", { name: /QR para identificarte/ });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("QR listo. Esperando tu huella.");
    await act(() => vi.advanceTimersByTimeAsync(2100));
    expect(screen.getByText(/vence en/)).toHaveTextContent("0:03");
    expect(status).toHaveTextContent("QR listo. Esperando tu huella.");
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(status).toHaveTextContent("Se acabó el tiempo del QR.");
  });

  it("el foco queda en el panel cuando vence el QR o se pide otro", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <PasskeyQrPanel {...props({ start: vi.fn().mockResolvedValue({ ...ready, seconds: 3 }) })}>
        <button type="button">Usar mi PIN</button>
      </PasskeyQrPanel>,
    );
    await screen.findByRole("img", { name: /QR para identificarte/ });
    const panel = screen.getByRole("region", { name: "QR para identificarte" });
    screen.getByRole("button", { name: "Usar mi PIN" }).focus();
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(panel).toHaveFocus();
    const again = screen.getByRole("button", { name: "Generar otro QR" });
    again.focus();
    fireEvent.click(again);
    await screen.findByRole("img", { name: /QR para identificarte/ });
    expect(panel).toHaveFocus();
  });
});
