import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SearchField, shortPlaceholder } from "./SearchField";

describe("SearchField", () => {
  it("usa la etiqueta completa como nombre y un texto de ayuda corto", () => {
    const onChange = vi.fn();
    render(<SearchField id="s" label="Buscar por patente o vivienda" value="" onChange={onChange} />);
    const field = screen.getByRole("searchbox", { name: "Buscar por patente o vivienda" });
    expect(field).toHaveAttribute("placeholder", "Patente o vivienda");
    fireEvent.change(field, { target: { value: "bbcc" } });
    expect(onChange).toHaveBeenCalledWith("bbcc");
  });

  it("deja igual una etiqueta que no empieza con Buscar por", () => {
    expect(shortPlaceholder("Nombre o RUT")).toBe("Nombre o RUT");
  });
});
