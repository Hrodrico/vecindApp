import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/components/ui/action-result";
import { PhoneForm } from "./PhoneForm";

describe("PhoneForm", () => {
  it("formatea el celular al escribir y lo envía", async () => {
    const user = userEvent.setup();
    const action = vi.fn(async (): Promise<ActionResult> => ({ status: "success", message: "Celular guardado" }));
    render(<PhoneForm phone="9 0000 0001" action={action} hint="Se avisa a la administración." />);
    // * Se ve como un dato; "Editar" abre el campo.
    expect(screen.getByText("9 0000 0001")).toBeInTheDocument();
    expect(screen.queryByLabelText("Celular")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Editar celular" }));
    const field = screen.getByLabelText("Celular");
    expect(field).toHaveValue("9 0000 0001");
    expect(field).toHaveFocus();

    await user.clear(field);
    await user.type(field, "56912345678");
    expect(field).toHaveValue("9 1234 5678");
    await user.click(screen.getByRole("button", { name: "Guardar celular" }));
    expect((action.mock.calls[0] as unknown as [ActionResult, FormData])[1].get("phone")).toBe("9 1234 5678");
    // * Guardado, vuelve a verse como dato con el número nuevo.
    expect(await screen.findByText("9 1234 5678")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar celular" })).toHaveFocus();
  });

  it("cancelar vuelve al número guardado sin enviar", async () => {
    const user = userEvent.setup();
    const action = vi.fn(async (): Promise<ActionResult> => ({ status: "success", message: "Celular guardado" }));
    render(<PhoneForm phone="9 0000 0001" action={action} hint="Se avisa a la administración." />);
    await user.click(screen.getByRole("button", { name: "Editar celular" }));
    await user.clear(screen.getByLabelText("Celular"));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText("9 0000 0001")).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("sin celular guardado parte editando y sin cancelar", () => {
    render(<PhoneForm phone="" action={vi.fn()} hint="Se avisa a la administración." />);
    expect(screen.getByLabelText("Celular")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar" })).not.toBeInTheDocument();
  });

  it("muestra el error junto al campo", async () => {
    const user = userEvent.setup();
    const action = vi.fn(async (): Promise<ActionResult> => ({ status: "error", message: "Escribe tu celular." }));
    render(<PhoneForm phone="" action={action} hint="Se avisa a la administración." />);
    await user.type(screen.getByLabelText("Celular"), "9");
    await user.click(screen.getByRole("button", { name: "Guardar celular" }));
    expect(await screen.findByText("Escribe tu celular.")).toBeInTheDocument();
    expect(screen.getByLabelText("Celular")).toHaveAttribute("aria-invalid", "true");
  });
});
