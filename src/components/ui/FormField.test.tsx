import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SelectField, TextField } from "./FormField";

describe("TextField", () => {
  it("asocia la ayuda al campo", () => {
    render(<TextField id="rut" label="RUT" hint="Con o sin puntos" />);
    const input = screen.getByLabelText("RUT");
    expect(input).toHaveAccessibleDescription("Con o sin puntos");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("con error lo marca inválido y lo describe", () => {
    render(<TextField id="rut" label="RUT" hint="Con o sin puntos" error="El RUT no es válido." />);
    const input = screen.getByLabelText("RUT");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Con o sin puntos El RUT no es válido.");
  });
});

describe("SelectField", () => {
  it("con error lo marca inválido", () => {
    render(
      <SelectField id="unidad" label="Vivienda" error="Elige la vivienda.">
        <option value="">Elige</option>
      </SelectField>,
    );
    expect(screen.getByLabelText("Vivienda")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Vivienda")).toHaveAccessibleDescription("Elige la vivienda.");
  });
});
