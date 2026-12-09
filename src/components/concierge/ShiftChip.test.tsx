import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ShiftChip } from "./ShiftChip";

describe("ShiftChip", () => {
  it("muestra el primer nombre de quien está de turno y lleva a cambiar de conserje", () => {
    render(<ShiftChip href="/turno" name="Juan Carlos Pérez" />);
    const link = screen.getByRole("link", { name: "De turno: Juan Carlos Pérez. Cambiar de conserje" });
    expect(link).toHaveAttribute("href", "/turno");
    expect(link).toHaveTextContent("Juan");
    expect(link).toHaveAttribute("data-shift", "identified");
  });

  it("sin nadie identificado, lo advierte e invita a identificarse", () => {
    render(<ShiftChip href="/turno" name={null} />);
    const link = screen.getByRole("link", { name: "Nadie se identificó en la caseta. Identificarme" });
    expect(link).toHaveTextContent("Sin identificar");
    expect(link).toHaveAttribute("data-shift", "unidentified");
  });
});
