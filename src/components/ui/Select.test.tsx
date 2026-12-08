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
});
