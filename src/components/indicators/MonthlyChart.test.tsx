import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MonthlyChart } from "./MonthlyChart";

const points = [
  { month: "2026-11-01", label: "nov", longLabel: "noviembre 2026", value: 4, display: "4" },
  { month: "2026-12-01", label: "dic", longLabel: "diciembre 2026", value: 2, display: "2" },
];

describe("MonthlyChart", () => {
  it("describe el gráfico en una frase y lo nombra para el lector de pantalla", () => {
    render(
      <MonthlyChart
        id="reservas"
        title="Reservas por mes"
        points={points}
        currentLabel="mes en curso"
        summary="Este mes: 2."
      />,
    );
    expect(screen.getByRole("figure", { name: "Reservas por mes" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Reservas por mes: Este mes: 2." })).toBeInTheDocument();
  });

  it("tiene los mismos números como tabla, con el mes en curso marcado", () => {
    render(
      <MonthlyChart
        id="reservas"
        title="Reservas por mes"
        points={points}
        currentLabel="mes en curso"
        summary="Este mes: 2."
      />,
    );
    const table = screen.getByRole("table", { hidden: true });
    const rows = within(table).getAllByRole("row", { hidden: true });
    expect(rows[1]).toHaveTextContent("noviembre 20264");
    expect(rows[2]).toHaveTextContent("diciembre 2026 (mes en curso)2");
  });

  it("destaca solo la barra del mes en curso", () => {
    const { container } = render(
      <MonthlyChart id="reservas" title="Reservas por mes" points={points} currentLabel="mes en curso" summary="" />,
    );
    expect(container.querySelectorAll("[data-current]")).toHaveLength(1);
  });
});
