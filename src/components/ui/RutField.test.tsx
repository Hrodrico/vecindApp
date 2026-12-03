import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RutField } from "./RutField";

describe("RutField", () => {
  it("solo deja números, puntos, guion y la K final", () => {
    render(<RutField id="rut" name="rut" label="RUT" />);
    fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "12a.345.678-k" } });
    expect(screen.getByLabelText("RUT")).toHaveValue("12.345.678-K");
  });

  it("la X aparece con texto, lo borra todo y deja el cursor en el campo", () => {
    render(<RutField id="rut" name="rut" label="RUT" defaultValue="12.345.678-5" />);
    const input = screen.getByLabelText("RUT");
    fireEvent.click(screen.getByRole("button", { name: "Borrar el RUT" }));
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Borrar el RUT" })).not.toBeInTheDocument();
  });

  it("controlado, avisa cada cambio; con foreign acepta un pasaporte", () => {
    const onValueChange = vi.fn();
    render(<RutField id="doc" label="Documento" value="AAB1" foreign onValueChange={onValueChange} />);
    fireEvent.change(screen.getByLabelText("Documento"), { target: { value: "AAB12" } });
    expect(onValueChange).toHaveBeenLastCalledWith("AAB12");
    fireEvent.click(screen.getByRole("button", { name: "Borrar el documento" }));
    expect(onValueChange).toHaveBeenLastCalledWith("");
  });
});
