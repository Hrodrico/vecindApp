import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { VisitorPassForm, type VisitorPassFormState } from "./VisitorPassForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const days = [{ value: "2026-12-14", label: "Hoy" }];
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("VisitorPassForm", () => {
  it("al agregar la última patente, el foco va a su campo", async () => {
    render(<VisitorPassForm action={vi.fn()} unitId="u1" days={days} />);
    await userEvent.click(screen.getByRole("radio", { name: "Empresa" }));
    await userEvent.click(screen.getByRole("button", { name: "Otra patente" }));
    await userEvent.click(screen.getByRole("button", { name: "Otra patente" }));
    await waitFor(() => expect(screen.getByLabelText("Patente 3")).toHaveFocus());
  });

  it("una empresa no puede pedir que no la llamen y lleva hasta 3 patentes", async () => {
    const action = vi.fn(async (): Promise<VisitorPassFormState> => ({
      status: "success",
      message: "Aires Sur autorizada",
    }));
    render(<VisitorPassForm action={action} unitId="u1" days={days} />);
    expect(screen.getByRole("checkbox", { name: /No me llamen/ })).toBeVisible();

    fireEvent.click(screen.getByRole("radio", { name: "Empresa" }));
    expect(screen.queryByRole("checkbox", { name: /No me llamen/ })).toBeNull();
    expect(screen.getByText(/te llamará siempre que lleguen/)).toBeVisible();

    type("Nombre de la empresa", "Aires Sur");
    type("Nombre del encargado", "Luis");
    type("Apellido del encargado", "Rojas");
    type("RUT del encargado", "123456785");
    type(/^Patente \(/, "BBCC12");
    fireEvent.click(screen.getByRole("button", { name: "Otra patente" }));
    fireEvent.click(screen.getByRole("button", { name: "Otra patente" }));
    expect(screen.queryByRole("button", { name: "Otra patente" })).toBeNull();
    type("Patente 2", "DDFF34");
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Autorizar empresa" })));

    const sent = Object.fromEntries((action.mock.calls[0] as unknown as [unknown, FormData])[1]);
    expect(sent).toMatchObject({ kind: "company", company: "Aires Sur", plate: "BBCC-12", plate2: "DDFF-34" });
    // * Guardada, el formulario vuelve a una visita.
    expect(screen.getByRole("radio", { name: "Visita" })).toBeChecked();
  });
});
