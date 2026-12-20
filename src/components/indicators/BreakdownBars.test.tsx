import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BreakdownBars } from "./BreakdownBars";

describe("BreakdownBars", () => {
  it("escribe cada número junto a su etiqueta", () => {
    render(
      <BreakdownBars
        title="Por categoría"
        items={[
          { key: "lighting", label: "Iluminación", value: 5, display: "5" },
          { key: "gates", label: "Portones", value: 1, display: "1" },
        ]}
        emptyText="Sin datos."
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Iluminación5");
    expect(items[1]).toHaveTextContent("Portones1");
  });

  it("sin datos lo dice", () => {
    render(<BreakdownBars title="Por categoría" items={[]} emptyText="Sin datos en estos meses." />);
    expect(screen.getByText("Sin datos en estos meses.")).toBeInTheDocument();
  });
});
