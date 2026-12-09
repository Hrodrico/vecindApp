import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConciergeSettingsForm } from "./ConciergeSettingsForm";

const props = { pinLength: 4, pinLengths: [4, 6], shiftCounts: [1, 2, 3, 4], action: vi.fn() };
const summary = () => screen.getByRole("list", { name: "Resumen de los turnos" });

describe("ConciergeSettingsForm", () => {
  it("parte con la cantidad de turnos guardada y la hora del primero", () => {
    render(<ConciergeSettingsForm {...props} shiftTimes={["08:00", "20:00"]} />);
    expect(screen.getByRole("radio", { name: /2 turnos/ })).toBeChecked();
    expect(screen.getByLabelText("¿A qué hora empieza el primer turno?")).toHaveValue("08:00");
    expect(summary()).toHaveTextContent("Turno 1: de 08:00 a 20:00.Turno 2: de 20:00 a 08:00.");
  });

  it("solo se escribe la primera hora: el resto se calcula y siempre cuadra", () => {
    render(<ConciergeSettingsForm {...props} shiftTimes={["08:00", "20:00"]} />);
    fireEvent.click(screen.getByRole("radio", { name: /3 turnos/ }));
    fireEvent.change(screen.getByLabelText("¿A qué hora empieza el primer turno?"), { target: { value: "07:00" } });
    expect(summary()).toHaveTextContent(
      "Turno 1: de 07:00 a 15:00.Turno 2: de 15:00 a 23:00.Turno 3: de 23:00 a 07:00.",
    );
  });

  it("con un solo turno, dice que dura 24 horas", () => {
    render(<ConciergeSettingsForm {...props} shiftTimes={["08:00"]} />);
    expect(screen.getByLabelText("¿A qué hora cambia el turno?")).toHaveValue("08:00");
    expect(screen.getByText("Un turno de 24 horas: cambia a las 08:00.")).toBeInTheDocument();
  });
});
