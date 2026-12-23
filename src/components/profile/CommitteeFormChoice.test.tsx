import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommitteeFormChoice } from "./CommitteeFormChoice";

const options = [
  { value: "male", label: "Presidente" },
  { value: "female", label: "Presidenta" },
  { value: "", label: "Presidente/a" },
];

describe("CommitteeFormChoice", () => {
  it("ofrece cada forma y el nombre neutro, con la actual marcada", () => {
    render(<CommitteeFormChoice current="female" options={options} action={vi.fn()} />);
    const group = screen.getByRole("group", { name: "Cómo se escribe tu cargo" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Presidenta" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Presidente" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveAttribute("type", "submit");
  });

  it("sin elegir, marca el nombre neutro", () => {
    render(<CommitteeFormChoice current="" options={options} action={vi.fn()} />);
    expect(screen.getByRole("radio", { name: "Presidente/a" })).toBeChecked();
  });
});
