import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ComboboxField } from "./ComboboxField";

const options = ["Casa 1", "Casa 14", "Casa 140", "Casa 2"].map((label, i) => ({ value: `u${i}`, label }));

function Field({ onBlur = vi.fn() }: { onBlur?: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <form>
      <ComboboxField
        id="unit"
        name="unitId"
        label="Vivienda"
        options={options}
        value={value}
        onValueChange={setValue}
        onBlur={onBlur}
        clearLabel="Borrar la vivienda"
        emptyMessage="Ninguna vivienda con ese número"
      />
      <span data-testid="value">{value}</span>
    </form>
  );
}

describe("ComboboxField", () => {
  it("filtra por número, con el número exacto primero, y elige con un toque", () => {
    render(<Field />);
    const input = screen.getByRole("combobox", { name: "Vivienda" });
    fireEvent.change(input, { target: { value: "14" } });
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Casa 14", "Casa 140"]);
    fireEvent.click(screen.getByRole("option", { name: "Casa 140" }));
    expect(input).toHaveValue("Casa 140");
    expect(screen.getByTestId("value")).toHaveTextContent("u2");
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("con el teclado: flechas y Enter (sin enviar el formulario)", () => {
    render(<Field />);
    const input = screen.getByRole("combobox", { name: "Vivienda" });
    fireEvent.change(input, { target: { value: "casa" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Casa 14" }).id);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("value")).toHaveTextContent("u1");
  });

  it("al salir elige la opción si no hay duda; si la hay, deja lo escrito sin elegir", () => {
    const onBlur = vi.fn();
    render(<Field onBlur={onBlur} />);
    const input = screen.getByRole("combobox", { name: "Vivienda" });
    fireEvent.change(input, { target: { value: "2" } });
    fireEvent.blur(input);
    expect(input).toHaveValue("Casa 2");
    expect(onBlur).toHaveBeenLastCalledWith("u3");

    fireEvent.change(input, { target: { value: "casa" } });
    fireEvent.blur(input);
    expect(input).toHaveValue("casa");
    expect(onBlur).toHaveBeenLastCalledWith("");
  });

  it("avisa si nada coincide y la X borra la elección", () => {
    render(<Field />);
    const input = screen.getByRole("combobox", { name: "Vivienda" });
    fireEvent.change(input, { target: { value: "99" } });
    expect(screen.getByText("Ninguna vivienda con ese número")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Borrar la vivienda" }));
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
  });

  it("con texto libre: sugiere, acepta lo escrito y Enter no lo cambia por una opción", () => {
    function Free() {
      const [value, setValue] = useState("");
      return (
        <form onSubmit={(e) => e.preventDefault()}>
          <ComboboxField
            id="purpose"
            name="purpose"
            label="Motivo"
            options={["Trámite municipal", "Trámite bancario"].map((label) => ({ value: label, label }))}
            value={value}
            onValueChange={setValue}
            clearLabel="Borrar el motivo"
            freeText
          />
          <span data-testid="value">{value}</span>
        </form>
      );
    }
    render(<Free />);
    const input = screen.getByRole("combobox", { name: "Motivo" });
    fireEvent.change(input, { target: { value: "Trámite" } });
    expect(screen.getAllByRole("option")).toHaveLength(2);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("value")).toHaveTextContent(/^Trámite$/);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("value")).toHaveTextContent("Trámite municipal");
    fireEvent.change(input, { target: { value: "Beca" } });
    fireEvent.blur(input);
    expect(input).toHaveValue("Beca");
  });
});
