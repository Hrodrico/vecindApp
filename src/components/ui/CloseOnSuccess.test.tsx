import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ActionMenu } from "./ActionMenu";
import { ClosingDetails } from "./CloseOnSuccess";
import { FormMessage } from "./FormMessage";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

type State = { status: string; message?: string };

describe("cerrar al guardar", () => {
  it("el panel del menú ⋮ se cierra cuando su formulario responde con éxito, no con error", async () => {
    const view = (state: State) => (
      <ActionMenu label="Opciones" actions={[{ id: "edit", label: "Editar", panel: <FormMessage state={state} /> }]} />
    );
    const { rerender } = render(view({ status: "idle" }));
    await userEvent.click(screen.getByRole("button", { name: "Opciones" }));
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.getByRole("region", { name: "Editar" })).toBeInTheDocument();

    rerender(view({ status: "error", message: "Falta el nombre." }));
    expect(screen.getByRole("region", { name: "Editar" })).toBeInTheDocument();
    rerender(view({ status: "success", message: "Guardado." }));
    expect(screen.queryByRole("region", { name: "Editar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Opciones" })).toHaveFocus();
  });

  it("si la página ya lo cerró con los datos nuevos, el foco igual vuelve a su botón", () => {
    const view = (open: boolean, state: State) => (
      <ClosingDetails open={open}>
        <summary>Datos</summary>
        <button type="button">Guardar</button>
        <FormMessage state={state} />
      </ClosingDetails>
    );
    const { rerender } = render(view(true, { status: "idle" }));
    screen.getByRole("button", { name: "Guardar" }).focus();
    rerender(view(false, { status: "success", message: "Guardado." }));
    expect(screen.getByText("Datos")).toHaveFocus();
  });

  it("ClosingDetails se cierra con el éxito de adentro o, con closeOn, con uno de afuera si envió su formulario", () => {
    const view = (inside: State, outside: State) => (
      <>
        <ClosingDetails open data-testid="adentro">
          <summary>Editar</summary>
          <FormMessage state={inside} />
        </ClosingDetails>
        <ClosingDetails open data-testid="afuera" closeOn={outside}>
          <summary>Renombrar</summary>
          <form aria-label="Renombrar" onSubmit={(event) => event.preventDefault()} />
        </ClosingDetails>
      </>
    );
    const idle = { status: "idle" };
    const { rerender } = render(view(idle, idle));
    const inner = screen.getByTestId("adentro") as HTMLDetailsElement;
    const outer = screen.getByTestId("afuera") as HTMLDetailsElement;
    rerender(view({ status: "success", message: "Guardado." }, idle));
    expect(inner.open).toBe(false);
    expect(outer.open).toBe(true);
    const saved = { status: "success", message: "Guardado." };
    // * Otra acción de la lista con el mismo resultado no lo cierra: solo la que se envió desde adentro.
    rerender(view(saved, { status: "success", message: "Desactivada." }));
    expect(outer.open).toBe(true);
    fireEvent.submit(screen.getByRole("form", { name: "Renombrar" }));
    rerender(view(saved, { status: "success", message: "Renombrada." }));
    expect(outer.open).toBe(false);
  });
});
