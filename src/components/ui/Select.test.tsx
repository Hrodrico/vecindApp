import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Select } from "./Select";

describe("Select", () => {
  it("es un select de verdad: se elige con su etiqueta y el chevron es decorativo", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <label>
        Tipo
        <Select name="kind" defaultValue="visit">
          <option value="visit">Visita</option>
          <option value="delivery">Repartidor</option>
        </Select>
      </label>,
    );
    const select = screen.getByRole("combobox", { name: "Tipo" });
    await user.selectOptions(select, "delivery");
    expect(select).toHaveValue("delivery");
    expect(container.querySelector("svg")?.closest("[aria-hidden]")).not.toBeNull();
  });

  it("al reiniciarse el formulario vuelve a lo que trae la página, no a la primera opción", async () => {
    const user = userEvent.setup();
    const field = (saved: string) => (
      <form aria-label="Cargos">
        <label>
          Cargo
          <Select name="position" defaultValue={saved}>
            <option value="">Sin cargo</option>
            <option value="president">Presidente/a</option>
            <option value="treasurer">Tesorero/a</option>
          </Select>
        </label>
      </form>
    );
    const { rerender } = render(field("president"));
    const select = screen.getByLabelText("Cargo");
    const form = screen.getByRole("form", { name: "Cargos" }) as HTMLFormElement;

    await user.selectOptions(select, "treasurer");
    form.reset();
    expect(select).toHaveValue("president");

    // * Tras guardar, la página trae el valor nuevo y el reinicio lo conserva.
    rerender(field("treasurer"));
    await user.selectOptions(select, "treasurer");
    form.reset();
    expect(select).toHaveValue("treasurer");
  });
});
