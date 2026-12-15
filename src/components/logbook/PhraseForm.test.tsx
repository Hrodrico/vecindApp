import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ResultAction } from "@/components/ui/action-result";
import { PhraseForm } from "./PhraseForm";

describe("PhraseForm", () => {
  it("agrega una frase y deja el campo vacío para la siguiente", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Frase agregada." }));
    render(<PhraseForm action={action} submitLabel="Agregar frase" />);
    const field = screen.getByRole("textbox", { name: "Frase" });
    const notes = screen.getByRole("textbox", { name: /^Detalle/ });
    await userEvent.type(field, "Ronda sin novedades");
    await userEvent.type(notes, "Portones cerrados");
    await userEvent.click(screen.getByRole("button", { name: "Agregar frase" }));
    await waitFor(() => expect(action.mock.calls[0][1].get("text")).toBe("Ronda sin novedades"));
    expect(action.mock.calls[0][1].get("notes")).toBe("Portones cerrados");
    await waitFor(() => expect(field).toHaveValue(""));
    expect(notes).toHaveValue("");
  });

  it("al editar envía su id", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Frase guardada." }));
    render(
      <PhraseForm
        action={action}
        id="f1"
        initial={{ text: "Ronda", notes: "Sin novedades" }}
        submitLabel="Guardar cambios"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(action.mock.calls[0][1].get("id")).toBe("f1"));
    expect(screen.getByRole("textbox", { name: "Frase" })).toHaveValue("Ronda");
    expect(screen.getByRole("textbox", { name: /^Detalle/ })).toHaveValue("Sin novedades");
  });
});
