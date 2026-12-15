import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DateField } from "./DateField";

function Controlled({ onChange }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState("2026-12-15");
  return (
    <DateField
      id="dia"
      name="dia"
      label="Día"
      value={value}
      today="2026-12-15"
      onValueChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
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

describe("DateField", () => {
  it("muestra el día escrito y lo lleva en el formulario", () => {
    const { container } = render(<Controlled />);
    const field = screen.getByLabelText("Día");
    expect(field).toHaveTextContent("mar 15 dic 2026");
    expect(field).toHaveAttribute("data-value", "2026-12-15");
    expect(container.querySelector<HTMLInputElement>('input[name="dia"]')?.value).toBe("2026-12-15");
  });

  it("al tocarlo abre el calendario y al elegir un día se cierra con el día nuevo", async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    await userEvent.click(screen.getByLabelText("Día"));
    expect(screen.getByRole("dialog", { name: "Elegir el día" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^lunes, 7 de diciembre de 2026/ }));
    expect(onChange).toHaveBeenCalledWith("2026-12-07");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Día")).toHaveTextContent("lun 7 dic 2026");
    expect(screen.getByLabelText("Día")).toHaveFocus();
  });

  it("Esc cierra el calendario y devuelve el foco al campo", async () => {
    const onBlur = vi.fn();
    render(<DateField id="d" label="Fecha" onBlur={onBlur} />);
    await userEvent.click(screen.getByLabelText("Fecha"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Fecha")).toHaveFocus();
    expect(onBlur).toHaveBeenCalled();
  });

  it("Hoy elige el día de hoy y Borrar lo deja vacío si no es obligatorio", async () => {
    render(<DateField id="d" label="Fecha" defaultValue="2026-12-01" today="2026-12-15" />);
    await userEvent.click(screen.getByLabelText("Fecha"));
    await userEvent.click(screen.getByRole("button", { name: "Hoy" }));
    expect(screen.getByLabelText("Fecha")).toHaveAttribute("data-value", "2026-12-15");
    await userEvent.click(screen.getByLabelText("Fecha"));
    await userEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(screen.getByLabelText("Fecha")).toHaveTextContent("Elegir un día");
  });

  it("obligatorio y vacío: el error de la app en vez del globo del navegador", () => {
    render(
      <form>
        <DateField id="d" name="d" label="Fecha" required />
      </form>,
    );
    expect(screen.queryByRole("button", { name: "Borrar" })).not.toBeInTheDocument();
    const form = document.querySelector("form")!;
    act(() => {
      form.checkValidity();
    });
    expect(screen.getByText("Este campo es requerido")).toBeInTheDocument();
    expect(screen.getByLabelText("Fecha")).toHaveFocus();
  });
});
