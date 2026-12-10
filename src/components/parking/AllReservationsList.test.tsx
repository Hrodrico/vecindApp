import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AllReservationsList, type AllReservationsItem, type StaffReservationState } from "./AllReservationsList";
import { notify } from "@/components/ui/notify";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const items: AllReservationsItem[] = [
  {
    id: "a",
    spotLabel: "Estac. 3",
    unitLabel: "Casa 5",
    residentName: "Ana Demo",
    rangeLabel: "Hoy, 10:00 – 12:00",
    status: "ongoing",
  },
  {
    id: "b",
    spotLabel: "Estac. 4",
    unitLabel: "Casa 6",
    residentName: "Juan Demo",
    rangeLabel: "Hoy, 08:00 – 09:00",
    status: "finished",
  },
  {
    id: "c",
    spotLabel: "Estac. 5",
    unitLabel: "Casa 7",
    residentName: "Rosa Demo",
    rangeLabel: "Mañana, 10:00 – 11:00",
    status: "upcoming",
  },
];

describe("AllReservationsList", () => {
  it("muestra estacionamiento, vivienda, residente, horario y estado", () => {
    render(<AllReservationsList items={items} emptyText="Sin reservas" />);
    const [first, second] = screen.getAllByRole("listitem");
    expect(first).toHaveTextContent("Estac. 3 · Casa 5");
    expect(within(first).getByText("Ana Demo")).toBeInTheDocument();
    expect(within(first).getByText("En curso")).toBeInTheDocument();
    expect(second).toHaveAttribute("data-status", "finished");
  });

  it("muestra el texto vacío sin reservas", () => {
    render(<AllReservationsList items={[]} emptyText="Sin reservas" />);
    expect(screen.getByText("Sin reservas")).toBeInTheDocument();
  });

  it("sin acción es solo de lectura", () => {
    render(<AllReservationsList items={items} emptyText="" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("con acción permite liberar la en curso y cancelar la próxima con advertencia", async () => {
    const action = vi.fn<(state: StaffReservationState, formData: FormData) => Promise<StaffReservationState>>(
      async () => ({
        status: "success",
        message: "Cancelada la reserva del Estac. 5.",
      }),
    );
    render(<AllReservationsList items={items} emptyText="" action={action} />);

    expect(screen.getByRole("button", { name: "Liberar Estac. 3 de Casa 5" })).toBeInTheDocument();
    // * Las terminadas no tienen acciones.
    expect(within(screen.getAllByRole("listitem")[1]).queryByRole("button")).not.toBeInTheDocument();

    const upcoming = screen.getAllByRole("listitem")[2];
    // * Cancelar una próxima pide confirmar; "Mantener reserva" cierra la pregunta sin enviar nada.
    fireEvent.click(within(upcoming).getByRole("button", { name: /^Cancelar la reserva del/ }));
    fireEvent.click(within(upcoming).getByRole("button", { name: "Mantener reserva" }));
    expect(within(upcoming).queryByText(/le avisaremos en la app/)).not.toBeInTheDocument();
    fireEvent.click(within(upcoming).getByRole("button", { name: /^Cancelar la reserva del/ }));
    expect(within(upcoming).getByText(/Rosa Demo lo pidió: le avisaremos en la app/)).toBeInTheDocument();
    fireEvent.change(within(upcoming).getByLabelText(/Motivo/), { target: { value: "La visita no viene" } });
    fireEvent.click(within(upcoming).getByRole("button", { name: "Cancelar reserva y avisar" }));

    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Cancelada la reserva del Estac. 5."));
    const formData = action.mock.calls[0]?.[1];
    expect(formData?.get("id")).toBe("c");
    expect(formData?.get("reason")).toBe("La visita no viene");
  });
});
