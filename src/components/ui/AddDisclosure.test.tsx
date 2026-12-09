import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AddDisclosure } from "./AddDisclosure";
import { FormMessage } from "./FormMessage";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

function details(): HTMLDetailsElement {
  const element = screen.getByRole("region", { name: "Agregar conserje" }).querySelector("details");
  if (!element) throw new Error("Sin <details>.");
  return element;
}

describe("AddDisclosure", () => {
  it("parte cerrado, salvo que se pida abierto", () => {
    const { rerender } = render(
      <AddDisclosure id="agregar" label="Agregar conserje">
        <p>Formulario</p>
      </AddDisclosure>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Agregar conserje" })).toBeInTheDocument();
    expect(details().open).toBe(false);

    rerender(
      <AddDisclosure id="agregar" label="Agregar conserje" defaultOpen>
        <p>Formulario</p>
      </AddDisclosure>,
    );
    expect(details().open).toBe(true);
  });

  it("se cierra cuando el formulario de adentro responde con éxito, no con error", () => {
    const view = (state: { status: string; message?: string }) => (
      <AddDisclosure id="agregar" label="Agregar conserje" defaultOpen>
        <FormMessage state={state} />
      </AddDisclosure>
    );
    const { rerender } = render(view({ status: "idle" }));
    rerender(view({ status: "error", message: "Falta el RUT." }));
    expect(details().open).toBe(true);

    rerender(view({ status: "success", message: "Conserje agregado." }));
    expect(details().open).toBe(false);
    expect(details().querySelector("summary")).toHaveFocus();
  });
});
