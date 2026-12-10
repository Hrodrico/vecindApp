import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MaintenanceHistory } from "./MaintenanceHistory";

describe("MaintenanceHistory", () => {
  it("sin historial, dice el avance según el estado", () => {
    const { rerender, container } = render(<MaintenanceHistory items={[]} status="open" />);
    expect(screen.getByText(/Aún sin novedades/)).toBeInTheDocument();

    rerender(<MaintenanceHistory items={[]} status="in_progress" />);
    expect(screen.getByText("La gestión está trabajando en esto.")).toBeInTheDocument();

    // * Una cerrada no promete que "se revisará pronto".
    rerender(<MaintenanceHistory items={[]} status="resolved" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("muestra cada cambio con su nota y quién lo hizo", () => {
    render(
      <MaintenanceHistory
        status="in_progress"
        items={[
          {
            id: "u1",
            status: "in_progress",
            statusLabel: "En progreso",
            note: "Viene el técnico",
            byLine: "Hoy, 10:15",
          },
        ]}
      />,
    );
    expect(screen.getByRole("list", { name: "Historial" })).toBeInTheDocument();
    expect(screen.getByText("Viene el técnico")).toBeInTheDocument();
    expect(screen.queryByText("La gestión está trabajando en esto.")).not.toBeInTheDocument();
  });
});
