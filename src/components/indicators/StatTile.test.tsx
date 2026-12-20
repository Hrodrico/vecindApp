import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatTile } from "./StatTile";

describe("StatTile", () => {
  it("muestra la etiqueta, el número y el detalle como un dato de ficha", () => {
    render(
      <dl>
        <StatTile label="Reservas del mes pasado" value="38" detail="12 % más que octubre" />
      </dl>,
    );
    expect(screen.getByRole("term")).toHaveTextContent("Reservas del mes pasado");
    expect(screen.getAllByRole("definition").map((item) => item.textContent)).toEqual(["38", "12 % más que octubre"]);
  });
});
