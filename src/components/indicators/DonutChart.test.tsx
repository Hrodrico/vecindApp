import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DonutChart } from "./DonutChart";

const items = [
  { key: "visit", label: "Visita", value: 6, display: "6" },
  { key: "delivery", label: "Repartidor", value: 3, display: "3" },
  { key: "service", label: "Servicio", value: 1, display: "1" },
];

const renderDonut = (list = items) =>
  render(
    <DonutChart
      id="tipos"
      title="Por tipo"
      items={list}
      emptyText="Sin datos."
      totalDisplay="10"
      totalLabel="ingresos"
    />,
  );

describe("DonutChart", () => {
  it("escribe cada parte con su número y su porcentaje, y el total al centro", () => {
    renderDonut();
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Visita660 %");
    expect(rows[2]).toHaveTextContent("Servicio110 %");
    expect(
      screen.getByRole("img", { name: "Por tipo: Visita 60 %, Repartidor 30 %, Servicio 10 %" }),
    ).toHaveTextContent("10ingresos");
  });

  it("al mirar una parte, el centro dice su porcentaje", () => {
    renderDonut();
    fireEvent.pointerEnter(screen.getAllByRole("listitem")[1], { pointerType: "mouse" });
    expect(screen.getByRole("img")).toHaveTextContent("30 %Repartidor");
    fireEvent.pointerLeave(screen.getAllByRole("listitem")[1], { pointerType: "mouse" });
    expect(screen.getByRole("img")).toHaveTextContent("10ingresos");
  });

  it("sin datos lo dice", () => {
    renderDonut([]);
    expect(screen.getByText("Sin datos.")).toBeInTheDocument();
  });
});
