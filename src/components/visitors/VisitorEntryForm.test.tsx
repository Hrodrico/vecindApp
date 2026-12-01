import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VisitorEntryForm, type VisitorFormState } from "./VisitorEntryForm";

const props = {
  units: [
    { value: "u1", label: "Casa 1" },
    { value: "u2", label: "Casa 2" },
  ],
  kinds: [
    { value: "visit", label: "Visita" },
    { value: "contractor", label: "Maestro o empresa" },
  ],
  parkingOptions: [
    { value: "visitor_spot", label: "Estacionamiento de visitas" },
    { value: "street", label: "Afuera de la casa" },
    { value: "none", label: "Sin vehículo" },
  ],
  spots: [{ value: "7", label: "Estacionamiento 7" }],
};

type Action = (state: VisitorFormState, formData: FormData) => Promise<VisitorFormState>;

function fill() {
  fireEvent.change(screen.getByLabelText("Vivienda a la que va"), { target: { value: "u2" } });
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Juan" } });
  fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: "Pérez" } });
  fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "12.345.678-5" } });
  fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "abcd12" } });
  fireEvent.change(screen.getByLabelText("Estacionamiento que ocupa"), { target: { value: "7" } });
}

describe("VisitorEntryForm", () => {
  it("pide el estacionamiento solo en el de visitas y la patente solo con vehículo", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    expect(screen.getByLabelText("Estacionamiento que ocupa")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Afuera de la casa"));
    expect(screen.queryByLabelText("Estacionamiento que ocupa")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Patente")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Sin vehículo"));
    expect(screen.queryByLabelText("Patente")).not.toBeInTheDocument();
  });

  it("envía los datos y muestra el resultado", async () => {
    const action = vi.fn<Action>(async () => ({ status: "success", message: "Ingreso registrado: Juan Pérez a Casa 2.", entryId: "e1" }));
    render(<VisitorEntryForm {...props} action={action} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Ingreso registrado: Juan Pérez a Casa 2."));
    const formData = action.mock.calls[0]?.[1];
    expect(Object.fromEntries(formData ?? [])).toMatchObject({
      unitId: "u2",
      kind: "visit",
      firstName: "Juan",
      lastName: "Pérez",
      rut: "12.345.678-5",
      parking: "visitor_spot",
      spotId: "7",
    });
    // * Tras registrar, el formulario queda listo para la siguiente visita.
    expect(screen.getByLabelText("Nombre")).toHaveValue("");
  });

  it("si hay un error conserva lo escrito", async () => {
    const action = vi.fn<Action>(async () => ({ status: "error", message: "El RUT no es válido." }));
    render(<VisitorEntryForm {...props} action={action} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("El RUT no es válido."));
    expect(screen.getByLabelText("Nombre")).toHaveValue("Juan");
  });
});
