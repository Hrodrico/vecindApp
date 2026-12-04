import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { notify, toastText } from "./notify";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe("notify", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra el éxito con la librería, unos segundos según el largo del mensaje", () => {
    const message = "Patente BBCC-12 agregada.";
    notify.success(message);
    expect(toast.success).toHaveBeenCalledWith("Patente BBCC-12 agregada", { duration: 4000 + message.length * 30 });
  });

  it("el error queda 2 segundos más, para alcanzar a leerlo", () => {
    const message = "La patente ya existe.";
    notify.error(message);
    expect(toast.error).toHaveBeenCalledWith("La patente ya existe", { duration: 4000 + message.length * 30 + 2000 });
  });

  it("un mensaje muy largo no queda más de 10 segundos (más 2 si es error)", () => {
    const long = "x".repeat(500);
    notify.success(long);
    notify.error(long);
    expect(toast.success).toHaveBeenCalledWith(long, { duration: 10_000 });
    expect(toast.error).toHaveBeenCalledWith(long, { duration: 12_000 });
  });

  it("quita solo el punto final; los puntos suspensivos y los de adentro quedan", () => {
    expect(toastText("Comentario borrado. ")).toBe("Comentario borrado");
    expect(toastText("Reservado: hoy 10:00. Avisa a la visita.")).toBe("Reservado: hoy 10:00. Avisa a la visita");
    expect(toastText("Subiendo...")).toBe("Subiendo...");
    expect(toastText("Sin punto")).toBe("Sin punto");
  });
});
