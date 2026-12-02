import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { notify } from "./notify";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe("notify", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra el éxito con la librería, unos segundos según el largo del mensaje", () => {
    const message = "Patente BBCC-12 agregada.";
    notify.success(message);
    expect(toast.success).toHaveBeenCalledWith(message, { duration: 4000 + message.length * 30 });
  });

  it("el error queda 2 segundos más, para alcanzar a leerlo", () => {
    const message = "La patente ya existe.";
    notify.error(message);
    expect(toast.error).toHaveBeenCalledWith(message, { duration: 4000 + message.length * 30 + 2000 });
  });

  it("un mensaje muy largo no queda más de 10 segundos (más 2 si es error)", () => {
    const long = "x".repeat(500);
    notify.success(long);
    notify.error(long);
    expect(toast.success).toHaveBeenCalledWith(long, { duration: 10_000 });
    expect(toast.error).toHaveBeenCalledWith(long, { duration: 12_000 });
  });
});
