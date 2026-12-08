import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InlineField, SelectField, TextareaField, TextField } from "./FormField";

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

describe("campo obligatorio", () => {
  it("en vez del globo del navegador, dice bajo el campo que es requerido y se borra al escribir", () => {
    render(
      <form>
        <TextField id="titulo" label="Título" required />
      </form>,
    );
    const input = screen.getByLabelText("Título") as HTMLInputElement;
    const shown = fireEvent.invalid(input);
    // * preventDefault: el navegador no muestra su globo.
    expect(shown).toBe(false);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Este campo es requerido");
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "Hola" } });
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("igual en una lista, un texto largo y un campo con su botón al lado", () => {
    render(
      <form>
        <SelectField id="vivienda" label="Vivienda" required defaultValue="">
          <option value="">Elige</option>
        </SelectField>
        <TextareaField id="nota" label="Nota" required />
        <label htmlFor="comentario">Comentario</label>
        <InlineField id="comentario" inputClassName="" required>
          <button type="submit">Comentar</button>
        </InlineField>
      </form>,
    );
    for (const name of ["Vivienda", "Nota", "Comentario"]) {
      const field = screen.getByLabelText(name);
      fireEvent.invalid(field);
      expect(field).toHaveAccessibleDescription("Este campo es requerido");
    }
  });
});

describe("teléfono y correo", () => {
  it("el teléfono muestra +56 como guía, salvo que se escriba un número extranjero con +", () => {
    render(<TextField id="cel" label="Celular" type="tel" />);
    expect(screen.getByText("+56")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Celular"), { target: { value: "+54 11 1234 5678" } });
    expect(screen.queryByText("+56")).not.toBeInTheDocument();
  });

  it("el +56 no es parte del valor que se envía", () => {
    render(<TextField id="cel" name="phone" label="Celular" type="tel" defaultValue="9 1234 5678" />);
    expect(screen.getByLabelText("Celular")).toHaveValue("9 1234 5678");
  });
});
