import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VisitorEntryList, type VisitorEntryItem, type VisitorExitState } from "./VisitorEntryList";
import { notify } from "@/components/ui/notify";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const items: VisitorEntryItem[] = [
  {
    id: "a",
    name: "Juan Pérez",
    kindLabel: "Visita",
    unitLabel: "Casa 2",
    vehicleLabel: "ABCD12 · Estacionamiento 7",
    enteredLabel: "Entró hoy a las 10:15",
    rutLabel: "RUT 12.345.678-5",
    searchText: "juan perez casa 2 abcd12 123456785 12345678-5",
  },
  {
    id: "b",
    name: "María Soto",
    kindLabel: "Maestro o empresa",
    unitLabel: "Casa 3",
    vehicleLabel: "Sin vehículo",
    enteredLabel: "Entró hoy a las 09:00",
    exitedLabel: "Salió a las 11:00",
    searchText: "maria soto casa 3 111111111 11111111-1",
  },
];

describe("VisitorEntryList", () => {
  it("al vecino no le repite su vivienda y marca las que siguen dentro", () => {
    render(<VisitorEntryList items={items} emptyText="" ownUnit />);
    const [inside, left] = screen.getAllByRole("listitem");
    expect(inside).toHaveTextContent("Juan PérezDentro");
    expect(inside).not.toHaveTextContent("Casa 2");
    expect(left).not.toHaveTextContent("Dentro");
  });

  it("muestra quién vino, a qué vivienda, el vehículo y los horarios", () => {
    render(<VisitorEntryList items={items} emptyText="" />);
    expect(screen.getByText("Juan Pérez · Casa 2")).toBeInTheDocument();
    expect(screen.getByText("ABCD12 · Estacionamiento 7")).toBeInTheDocument();
    expect(screen.getByText(/RUT 12.345.678-5/)).toBeInTheDocument();
    expect(screen.getByText("Entró hoy a las 09:00 · Salió a las 11:00")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("muestra el texto vacío", () => {
    render(<VisitorEntryList items={[]} emptyText="Nadie dentro." />);
    expect(screen.getByText("Nadie dentro.")).toBeInTheDocument();
  });

  it("con acción permite registrar la salida de quien sigue dentro", async () => {
    const exitAction = vi.fn<(state: VisitorExitState, formData: FormData) => Promise<VisitorExitState>>(async () => ({
      status: "success",
      message: "Salida registrada.",
    }));
    render(<VisitorEntryList items={items} emptyText="" exitAction={exitAction} />);
    expect(screen.queryByRole("button", { name: "Registrar salida de María Soto" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Registrar salida de Juan Pérez" }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Salida registrada."));
    expect(exitAction.mock.calls[0]?.[1].get("id")).toBe("a");
  });

  it("con buscador filtra por patente, nombre, RUT o vivienda, sin tildes ni separadores", () => {
    render(<VisitorEntryList items={items} emptyText="" searchLabel="Buscar por patente, nombre, RUT o vivienda" />);
    const search = screen.getByLabelText("Buscar por patente, nombre, RUT o vivienda");
    fireEvent.change(search, { target: { value: "ABCD-12" } });
    expect(screen.getByText("Juan Pérez · Casa 2")).toBeInTheDocument();
    expect(screen.queryByText("María Soto · Casa 3")).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: "maría" } });
    expect(screen.getByText("María Soto · Casa 3")).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "nadie" } });
    expect(screen.getByText("Ninguna visita coincide con la búsqueda")).toBeInTheDocument();
  });

  it("muestra el plazo y las notas, y extiende con las horas y la nota elegidas", async () => {
    const extendAction = vi.fn<(state: VisitorExitState, formData: FormData) => Promise<VisitorExitState>>(
      async () => ({
        status: "success",
        message: "Plazo extendido hasta las 20:10.",
      }),
    );
    const overdue: VisitorEntryItem = {
      ...items[0],
      stay: { status: "overdue", label: "Plazo vencido hace 10 min (18:00): avisa a la administración" },
      notes: ["Mayordoma autoriza 1 h"],
    };
    render(
      <VisitorEntryList
        items={[overdue, items[1]]}
        emptyText=""
        extendAction={extendAction}
        extendOptions={[
          { value: "1", label: "1 h" },
          { value: "2", label: "2 h" },
        ]}
      />,
    );
    expect(screen.getByText(/Plazo vencido hace 10 min/)).toHaveAttribute("data-stay", "overdue");
    expect(screen.getByText("Nota: Mayordoma autoriza 1 h")).toBeInTheDocument();
    // * Solo la visita con plazo ofrece extenderlo.
    expect(screen.getAllByText("Extender plazo")).toHaveLength(1);

    const form = screen.getByRole("form", { name: "Extender el plazo de Juan Pérez" });
    fireEvent.change(screen.getByLabelText("Horas"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText(/Nota/), { target: { value: "Autoriza la administración" } });
    fireEvent.submit(form);
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Plazo extendido hasta las 20:10."));
    const formData = extendAction.mock.calls[0][1];
    expect(Object.fromEntries(formData)).toEqual({ id: "a", hours: "2", note: "Autoriza la administración" });
  });
});
