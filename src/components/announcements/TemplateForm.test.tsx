import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TemplateForm } from "./TemplateForm";
import type { TemplateFormState } from "./types";

type Action = (state: TemplateFormState, data: FormData) => Promise<TemplateFormState>;

describe("TemplateForm", () => {
  it("sin título no envía y lo marca; con título envía tipo, días y la casilla del celular", async () => {
    const action = vi.fn<Action>(async () => ({
      status: "success",
      message: "Agregado.",
    }));
    render(<TemplateForm action={action} canPush submitLabel="Agregar aviso rápido" />);
    const submit = screen.getByRole("button", { name: "Agregar aviso rápido" });

    await userEvent.click(submit);
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Título" })).toHaveAttribute("aria-invalid", "true");

    await userEvent.type(screen.getByRole("textbox", { name: "Título" }), "Sala de basura cerrada");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Se ve" }), "1");
    await userEvent.click(screen.getByRole("checkbox", { name: /Avisar también al celular/ }));
    await userEvent.click(submit);
    await waitFor(() => expect(action).toHaveBeenCalled());
    const data = action.mock.calls[0][1];
    expect(Object.fromEntries(data)).toMatchObject({
      kind: "service",
      title: "Sala de basura cerrada",
      visibleDays: "1",
      push: "on",
    });
  });

  it("al editar envía su id y, sin notificaciones del celular, no ofrece la casilla", async () => {
    const action = vi.fn<Action>(async () => ({
      status: "idle",
    }));
    render(
      <TemplateForm
        action={action}
        id="t1"
        initial={{ kind: "works", title: "Fumigación", body: "", visibleDays: 0, push: false }}
        canPush={false}
        submitLabel="Guardar cambios"
      />,
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(action.mock.calls[0][1].get("id")).toBe("t1");
  });
});
