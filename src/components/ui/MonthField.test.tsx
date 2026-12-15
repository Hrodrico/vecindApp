import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MonthField } from "./MonthField";

function Controlled({ initial = "", onChange }: { initial?: string; onChange?: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <form>
      <MonthField
        id="mes"
        name="mes"
        label="Nacimiento"
        min="1986-12"
        max="2026-12"
        current="2026-12"
        value={value}
        onValueChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
    </form>
  );
}

// * jsdom esconde todo `[popover]` pero no tiene `showPopover()`: se simula mostrándolo.
beforeEach(() => {
  HTMLElement.prototype.showPopover = function (this: HTMLElement) {
    this.style.display = "block";
  };
  HTMLElement.prototype.hidePopover = function (this: HTMLElement) {
    this.style.display = "";
  };
});

describe("MonthField", () => {
  it("muestra el mes escrito y lo lleva en el formulario", () => {
    const { container } = render(<Controlled initial="2023-03" />);
    const field = screen.getByLabelText("Nacimiento");
    expect(field).toHaveTextContent("Marzo 2023");
    expect(field).toHaveAttribute("data-value", "2023-03");
    expect(container.querySelector<HTMLInputElement>('input[name="mes"]')?.value).toBe("2023-03");
  });

  it("vacío, abre en el año actual; se cambia de año y al elegir un mes se cierra", async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    expect(screen.getByLabelText("Nacimiento")).toHaveTextContent("Elegir un mes");
    await userEvent.click(screen.getByLabelText("Nacimiento"));
    expect(screen.getByRole("dialog", { name: "Elegir el mes" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Meses de 2026" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Año anterior" }));
    await userEvent.click(screen.getByRole("button", { name: "mar" }));
    expect(onChange).toHaveBeenCalledWith("2025-03");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nacimiento")).toHaveTextContent("Marzo 2025");
    expect(screen.getByLabelText("Nacimiento")).toHaveFocus();
  });

  it("no deja elegir meses futuros ni fuera del rango", async () => {
    render(<Controlled />);
    await userEvent.click(screen.getByLabelText("Nacimiento"));
    expect(screen.getByRole("button", { name: "Año siguiente" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "dic" })).toBeEnabled();
    for (let i = 0; i < 40; i++) await userEvent.click(screen.getByRole("button", { name: "Año anterior" }));
    expect(screen.getByRole("group", { name: "Meses de 1986" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Año anterior" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "nov" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "dic" })).toBeEnabled();
  });

  it("el mes elegido va resaltado y Borrar lo quita", async () => {
    const onChange = vi.fn();
    render(<Controlled initial="2023-03" onChange={onChange} />);
    await userEvent.click(screen.getByLabelText("Nacimiento"));
    expect(screen.getByRole("button", { name: "mar" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(onChange).toHaveBeenCalledWith("");
    expect(screen.getByLabelText("Nacimiento")).toHaveTextContent("Elegir un mes");
  });

  it("Esc cierra la ventana, devuelve el foco y valida el campo", async () => {
    const onBlur = vi.fn();
    render(<MonthField id="m" label="Mes" value="" onValueChange={() => {}} onBlur={onBlur} />);
    await userEvent.click(screen.getByLabelText("Mes"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Mes")).toHaveFocus();
    expect(onBlur).toHaveBeenCalled();
  });

  it("obligatorio y vacío, muestra el error de la app", () => {
    const { container } = render(
      <form>
        <MonthField id="m" name="m" label="Mes" value="" onValueChange={() => {}} required />
      </form>,
    );
    act(() => {
      container.querySelector("form")?.checkValidity();
    });
    expect(screen.getByText("Este campo es requerido")).toBeInTheDocument();
  });
});
