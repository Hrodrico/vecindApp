import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DateField } from "./DateField";
import { TextField } from "./FormField";
import { TimeField } from "./TimeField";

describe("foco en el primer campo con error", () => {
  it("va al primero, aunque después haya una fecha y una hora sin completar", async () => {
    render(
      <form>
        <fieldset>
          <TextField id="titulo" name="titulo" label="Título" required />
          <DateField id="fecha" name="fecha" label="Fecha" required />
          <TimeField id="hora" name="hora" label="Hora" required />
        </fieldset>
        <button type="submit">Guardar</button>
      </form>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByLabelText("Título")).toHaveFocus();

    // * Con el título escrito, el primer error es la fecha: el foco va a su botón, no al campo oculto.
    await userEvent.type(screen.getByLabelText("Título"), "Navidad");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByLabelText(/^Fecha/)).toHaveFocus();
  });
});
