import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConciergeSettingsForm } from "./ConciergeSettingsForm";

const props = { pinLength: 4, pinLengths: [4, 6], shiftCounts: [1, 2, 3, 4], action: vi.fn() };

describe("ConciergeSettingsForm", () => {
  it("parte con la cantidad de turnos guardada y solo sus horas", () => {
    render(<ConciergeSettingsForm {...props} shiftTimes={["08:00", "20:00"]} />);
    expect(screen.getByRole("radio", { name: /2 turnos/ })).toBeChecked();
    expect(screen.getByLabelText("Turno 1")).toHaveValue("08:00");
    expect(screen.getByLabelText("Turno 2")).toHaveValue("20:00");
    expect(screen.queryByLabelText("Turno 3")).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Resumen de los turnos" })).toHaveTextContent(
      "Turno 1: de 08:00 a 20:00.Turno 2: de 20:00 a 08:00.",
    );
  });

  it("al elegir otra cantidad, reparte las horas desde el primer turno", () => {
    render(<ConciergeSettingsForm {...props} shiftTimes={["07:00", "19:00"]} />);
    fireEvent.click(screen.getByRole("radio", { name: /3 turnos/ }));
    expect(screen.getByLabelText("Turno 1")).toHaveValue("07:00");
    expect(screen.getByLabelText("Turno 2")).toHaveValue("15:00");
    expect(screen.getByLabelText("Turno 3")).toHaveValue("23:00");
  });

  it("con un solo turno, dice que dura 24 horas", () => {
    render(<ConciergeSettingsForm {...props} shiftTimes={["08:00"]} />);
    expect(screen.getByLabelText("Empieza")).toHaveValue("08:00");
    expect(screen.getByText("Un turno de 24 horas: cambia a las 08:00.")).toBeInTheDocument();
  });
});
