import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notify } from "@/components/ui/notify";
import { FormMessage } from "./FormMessage";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

describe("FormMessage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sin resultado no muestra nada, pero deja el aviso listo para el lector de pantalla", () => {
    const { container } = render(<FormMessage state={{ status: "idle" }} />);
    expect(container.querySelector("[aria-live]")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(notify.success).not.toHaveBeenCalled();
  });

  it("el error queda junto al formulario, como alerta (no como notificación)", () => {
    render(<FormMessage state={{ status: "error", message: "La patente no es válida." }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("La patente no es válida.");
    expect(notify.error).not.toHaveBeenCalled();
  });

  it("el éxito sale como notificación, una sola vez por resultado", () => {
    const state = { status: "success", message: "Patente BBCC-12 agregada." };
    const { rerender } = render(<FormMessage state={state} />);
    rerender(<FormMessage state={state} />);
    expect(notify.success).toHaveBeenCalledTimes(1);
    expect(notify.success).toHaveBeenCalledWith("Patente BBCC-12 agregada.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("el progreso queda junto al formulario, como estado", () => {
    render(<FormMessage state={{ status: "working", message: "Subiendo foto 1 de 2…" }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Subiendo foto 1 de 2…");
  });
});
