import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlateField } from "./PlateField";

describe("PlateField", () => {
  it("pone mayúsculas y el guion mientras se escribe, en autos y motos", () => {
    render(<PlateField id="plate" name="plate" label="Patente" />);
    const input = screen.getByLabelText("Patente");
    fireEvent.change(input, { target: { value: "bb-cc--12" } });
    expect(input).toHaveValue("BBCC-12");
    fireEvent.change(input, { target: { value: "abc12" } });
    expect(input).toHaveValue("ABC-12");
  });

  it("controlado, avisa cada cambio; con foreign, sin formato ni separadores", () => {
    const onValueChange = vi.fn();
    render(<PlateField id="plate" label="Patente" value="" foreign onValueChange={onValueChange} />);
    fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "1234 abc" } });
    expect(onValueChange).toHaveBeenLastCalledWith("1234ABC");
  });

  it("trae una X para borrarla", () => {
    render(<PlateField id="plate" name="plate" label="Patente" defaultValue="BBCC-12" />);
    fireEvent.click(screen.getByRole("button", { name: "Borrar la patente" }));
    expect(screen.getByLabelText("Patente")).toHaveValue("");
  });
});
