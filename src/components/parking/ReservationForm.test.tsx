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

function renderForm(reservations: { spotId: string; startsAt: string; endsAt: string }[] = []) {
  return render(
    <ReservationForm
      spots={spots}
      rules={rules}
      reservations={reservations}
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
          now={now}
          locale="es-CL"
          timeZone="America/Santiago"
          action={async () => ({ status: "success", message: "Reservado.", reservationId: "r2" })}
        />
        <ReservationList items={[item("r1"), item("r2")]} emptyText="Sin reservas" />
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Reservar" }));
    await waitFor(() => expect(screen.getByText("Reserva r2").closest("li")).toHaveFocus());
  });

  it("parte hoy, desde el bloque en curso y con 2 horas", () => {
    renderForm();
    expect(screen.getByLabelText("Día")).toHaveDisplayValue("Hoy");
    expect(screen.getByLabelText("Desde")).toHaveDisplayValue("12:00");
    expect(screen.getByLabelText("Duración")).toHaveDisplayValue("2 h");
  });

  it("sugiere primero un estacionamiento no accesible", () => {
    renderForm();
    expect(screen.getByRole("radio", { name: "Estacionamiento 2" })).toBeChecked();
  });

  it("deshabilita los estacionamientos ocupados en el horario elegido", () => {
    renderForm([{ spotId: "2", startsAt: "2026-12-01T15:00:00.000Z", endsAt: "2026-12-01T16:00:00.000Z" }]);
    expect(screen.getByRole("radio", { name: "Estacionamiento 2, ocupado" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Estacionamiento 3" })).toBeChecked();
  });

  it("pide aceptar mover el vehículo al elegir un estacionamiento accesible", async () => {
    renderForm();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: /Estacionamiento 1/ }));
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
        now={now}
        locale="es-CL"
        timeZone="America/Santiago"
        action={action}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Reservar" }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Reservado: Estacionamiento 2."));
    const formData = action.mock.calls[0][1];
    expect(Object.fromEntries(formData)).toMatchObject({
      date: "2026-12-01",
      start: "12:00",
      duration: "120",
      spotId: "2",
    });
  });
});
