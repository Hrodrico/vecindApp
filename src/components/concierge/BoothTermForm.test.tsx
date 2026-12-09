import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BoothTermForm } from "./BoothTermForm";

const options = [
  { value: "concierge", label: "Conserje", example: "Conserjería, conserjes" },
  { value: "guard", label: "Guardia", example: "Guardia, guardias" },
];

describe("BoothTermForm", () => {
  it("ofrece conserje o guardia, con el actual marcado", () => {
    render(<BoothTermForm current="guard" options={options} action={vi.fn()} />);
    expect(screen.getByRole("group", { name: "¿Cómo llaman al personal de la caseta?" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Guardia/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Conserje/ })).not.toBeChecked();
  });
});
