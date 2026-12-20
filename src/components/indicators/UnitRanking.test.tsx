import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UnitRanking } from "./UnitRanking";

describe("UnitRanking", () => {
  it("lista las viviendas con su número y la nota del plazo", () => {
    render(
      <UnitRanking
        title="Viviendas que más reservan"
        valueLabel="Reservas"
        rows={[{ unitId: "a", label: "Casa 7", display: "12" }]}
        note="Detalle por vivienda desde julio 2026."
        emptyText="Sin datos."
      />,
    );
    expect(screen.getByRole("rowheader", { name: "Casa 7" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "12" })).toBeInTheDocument();
    expect(screen.getByText("Detalle por vivienda desde julio 2026.")).toBeInTheDocument();
  });

  it("sin datos no muestra la tabla", () => {
    render(<UnitRanking title="Viviendas" valueLabel="Reservas" rows={[]} emptyText="Sin datos en estos meses." />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("Sin datos en estos meses.")).toBeInTheDocument();
  });
});
