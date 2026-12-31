import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ParkingRules } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import { ReservationForm, type ReservationFormState } from "./ReservationForm";
import { ReservationList } from "./ReservationList";
import { notify } from "@/components/ui/notify";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const rules: ParkingRules = { maxHours: 8, maxActivePerUnit: 4, bookingWindowDays: 2, slotMinutes: 30 };
const spots: ParkingSpot[] = [
  { id: "1", label: "Estacionamiento 1", accessible: true },
  { id: "2", label: "Estacionamiento 2" },
  { id: "3", label: "Estacionamiento 3" },
];
const now = "2026-12-01T15:10:00.000Z"; // 12:10 en Santiago

function renderForm(reservations: { spotId: string; startsAt: string; endsAt: string }[] = [], remaining = 3) {
  return render(
    <ReservationForm
      spots={spots}
      rules={rules}
      reservations={reservations}
      remaining={remaining}
      now={now}
      locale="es-CL"
      timeZone="America/Santiago"
      action={vi.fn(async () => ({ status: "idle" as const }))}
    />,
  );
}

describe("ReservationForm", () => {
  it("al reservar lleva el foco a la reserva nueva de la lista", async () => {
    const item = (id: string) => ({ id, spotLabel: `Reserva ${id}`, rangeLabel: "Hoy", ongoing: false });
    render(
      <>
        <ReservationForm
          spots={spots}
          rules={rules}
          reservations={[]}
          remaining={3}
          now={now}
          locale="es-CL"
          timeZone="America/Santiago"
          action={async () => ({ status: "success", message: "Reservado.", reservationIds: ["r2", "r3"] })}
        />
        <ReservationList items={[item("r1"), item("r2"), item("r3")]} emptyText="Sin reservas" />
      </>,
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 2" }));
    await userEvent.click(screen.getByRole("button", { name: "Reservar" }));
    await waitFor(() => expect(screen.getByText("Reserva r2").closest("li")).toHaveFocus());
    // * La próxima reserva parte de cero.
    expect(screen.getByRole("checkbox", { name: "Estacionamiento 2" })).not.toBeChecked();
  });

  it("parte hoy, desde el bloque en curso y con 2 horas", () => {
    renderForm();
    expect(screen.getByLabelText("Día")).toHaveDisplayValue("Hoy");
    expect(screen.getByLabelText("Desde")).toHaveDisplayValue("12:00");
    expect(screen.getByLabelText("Duración")).toHaveDisplayValue("2 h");
  });

  it("el libre para personas con discapacidad va en azul; ocupado, se ve como los demás ocupados", () => {
    const box = () => screen.getByRole("checkbox", { name: /Estacionamiento 1 \(para personas/ }).closest("label");
    const { unmount } = renderForm();
    expect(box()).toHaveClass("text-accessible");
    expect(screen.getByRole("checkbox", { name: "Estacionamiento 2" }).closest("label")).not.toHaveClass(
      "text-accessible",
    );
    unmount();
    renderForm([{ spotId: "1", startsAt: "2026-12-01T15:00:00.000Z", endsAt: "2026-12-01T18:00:00.000Z" }]);
    expect(box()).toHaveClass("line-through");
    expect(box()).not.toHaveClass("text-accessible");
  });

  it("ninguno viene elegido, y sin elegir no se envía: lo dice y lleva el foco al primero libre", async () => {
    renderForm();
    for (const box of screen.getAllByRole("checkbox")) expect(box).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Reservar" }));
    expect(screen.getByText("Elige al menos un estacionamiento.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Estacionamiento 1/ })).toHaveFocus();
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 2" }));
    expect(screen.queryByText("Elige al menos un estacionamiento.")).not.toBeInTheDocument();
  });

  it("cada toque marca o desmarca, y el botón dice cuántos", async () => {
    renderForm();
    const two = screen.getByRole("checkbox", { name: "Estacionamiento 2" });
    await userEvent.click(two);
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 3" }));
    expect(screen.getByRole("button", { name: "Reservar 2 estacionamientos" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Elegiste 2 de 3.");
    await userEvent.click(two);
    expect(two).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Reservar" })).toBeInTheDocument();
  });

  it("al llegar a lo que le queda a la vivienda, bloquea los demás", async () => {
    renderForm([], 2);
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 2" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 3" }));
    expect(screen.getByRole("checkbox", { name: /Estacionamiento 1/ })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Estacionamiento 3" })).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent("Elegiste 2, el máximo que te queda.");
  });

  it("sin reservas disponibles, lo explica y no deja enviar", () => {
    renderForm([], 0);
    expect(screen.getByRole("status")).toHaveTextContent("Tu vivienda ya tiene 4 reservas vigentes");
    expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
  });

  it("al cambiar la hora, desmarca el que está ocupado en la nueva", async () => {
    renderForm([{ spotId: "2", startsAt: "2026-12-01T21:00:00.000Z", endsAt: "2026-12-01T23:00:00.000Z" }]);
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 2" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 3" }));
    await userEvent.selectOptions(screen.getByLabelText("Desde"), "18:00");
    expect(screen.getByRole("checkbox", { name: "Estacionamiento 2, ocupado" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Estacionamiento 3" })).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("Elegiste 1 de 3.");
  });

  it("deshabilita los estacionamientos ocupados en el horario elegido", () => {
    renderForm([{ spotId: "2", startsAt: "2026-12-01T15:00:00.000Z", endsAt: "2026-12-01T16:00:00.000Z" }]);
    expect(screen.getByRole("checkbox", { name: "Estacionamiento 2, ocupado" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Estacionamiento 3" })).toBeEnabled();
  });

  it("pide aceptar mover el vehículo al elegir un estacionamiento accesible", async () => {
    renderForm();
    expect(screen.queryByRole("checkbox", { name: /mover mi vehículo/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: /Estacionamiento 1/ }));
    expect(screen.getByRole("checkbox", { name: /mover mi vehículo/ })).toBeRequired();
  });

  it("ofrece duraciones hasta el máximo de horas", () => {
    renderForm();
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toContain("8 h");
    expect(options).not.toContain("8 h 30 min");
  });
});

describe("ReservationForm al enviar", () => {
  it("envía los campos elegidos a la acción", async () => {
    const action = vi.fn<(state: ReservationFormState, formData: FormData) => Promise<ReservationFormState>>(
      async () => ({
        status: "success",
        message: "Reservado: Estacionamiento 2.",
      }),
    );
    render(
      <ReservationForm
        spots={spots}
        rules={rules}
        reservations={[]}
        remaining={3}
        now={now}
        locale="es-CL"
        timeZone="America/Santiago"
        action={action}
      />,
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 2" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Estacionamiento 3" }));
    await userEvent.click(screen.getByRole("button", { name: "Reservar 2 estacionamientos" }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Reservado: Estacionamiento 2."));
    const formData = action.mock.calls[0][1];
    expect(Object.fromEntries(formData)).toMatchObject({
      date: "2026-12-01",
      start: "12:00",
      duration: "120",
    });
    expect(formData.getAll("spotId")).toEqual(["2", "3"]);
  });
});
