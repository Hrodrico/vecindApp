import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MonthlyChart } from "./MonthlyChart";

const points = [
  { month: "2026-11-01", label: "nov", longLabel: "noviembre 2026", value: 4, display: "4" },
  { month: "2026-12-01", label: "dic", longLabel: "diciembre 2026", value: 2, display: "2", change: "Mes en curso" },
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

  it("con el teclado recorre los meses y lee el globo, desde el mes en curso", () => {
    const { container } = render(
      <MonthlyChart id="reservas" title="Reservas por mes" points={points} currentLabel="mes en curso" summary="" />,
    );
    const chart = screen.getByRole("img", { name: /Reservas por mes/ });
    fireEvent.keyDown(chart, { key: "End" });
    expect(container.querySelector("[aria-live]")).toHaveTextContent("diciembre 2026: 2. Mes en curso");
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(container.querySelector("[aria-live]")).toHaveTextContent("noviembre 2026: 4.");
    expect(container.querySelector("[data-active]")).toHaveTextContent("nov");
  });

  it("con el dedo, un toque muestra el globo y otro lo cierra", () => {
    const { container } = render(
      <MonthlyChart id="reservas" title="Reservas por mes" points={points} currentLabel="mes en curso" summary="" />,
    );
    const zone = container.querySelectorAll("rect.cursor-pointer")[0];
    fireEvent.pointerDown(zone, { pointerType: "touch" });
    fireEvent.click(zone);
    expect(container.querySelector("[data-active]")).toHaveTextContent("nov");
    fireEvent.pointerDown(zone, { pointerType: "touch" });
    fireEvent.click(zone);
    expect(container.querySelector("[data-active]")).toBeNull();
  });

  describe("dónde va el globo", () => {
    afterEach(() => vi.restoreAllMocks());

    // * jsdom no mide: el gráfico mide 120 px de alto y el globo 40.
    const measure = () => {
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(120);
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
    };

    it("va encima de una barra baja y al lado de una alta, para no tapar la frase de resumen", () => {
      measure();
      const { container } = render(
        <MonthlyChart id="reservas" title="Reservas por mes" points={points} currentLabel="mes en curso" summary="" />,
      );
      const chart = screen.getByRole("img", { name: /Reservas por mes/ });
      fireEvent.keyDown(chart, { key: "End" });
      expect(container.querySelector("[data-placement]")).toHaveAttribute("data-placement", "above");
      fireEvent.keyDown(chart, { key: "ArrowLeft" });
      expect(container.querySelector("[data-placement]")).toHaveAttribute("data-placement", "beside");
    });
  });
});
