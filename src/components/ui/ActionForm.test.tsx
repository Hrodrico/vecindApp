import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notify } from "@/components/ui/notify";
import { ActionForm } from "./ActionForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

describe("ActionForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("notifica el éxito de la acción", async () => {
    const action = vi.fn(async () => ({ status: "success" as const, message: "Comentario borrado." }));
    render(
      <ActionForm action={action}>
        <button type="submit">Borrar</button>
      </ActionForm>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Comentario borrado."));
  });

  it("y también el error: en un botón suelto no hay un campo junto al cual mostrarlo", async () => {
    const action = vi.fn(async () => ({ status: "error" as const, message: "El comentario ya no existe." }));
    render(
      <ActionForm action={action}>
        <button type="submit">Borrar</button>
      </ActionForm>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith("El comentario ya no existe."));
  });
});
