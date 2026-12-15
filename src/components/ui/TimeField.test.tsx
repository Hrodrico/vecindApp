import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TimeField } from "./TimeField";

// * jsdom esconde todo `[popover]` pero no tiene `showPopover()`: se simula mostrándolo.
beforeEach(() => {
  HTMLElement.prototype.showPopover = function (this: HTMLElement) {
    this.style.display = "block";
  };
  HTMLElement.prototype.hidePopover = function (this: HTMLElement) {
    this.style.display = "";
  };
});

describe("TimeField", () => {
  it("se escribe en 24 horas con los dos puntos solos y se completa al salir", async () => {
    const onChange = vi.fn();
    render(<TimeField id="t" name="t" label="Hora" onValueChange={onChange} />);
    const field = screen.getByLabelText("Hora");
    await userEvent.type(field, "1430");
    expect(field).toHaveValue("14:30");
    await userEvent.clear(field);
    await userEvent.type(field, "9");
    await userEvent.tab();
    expect(field).toHaveValue("09:00");
    expect(onChange).toHaveBeenLastCalledWith("09:00");
  });

  it("con el reloj se elige la hora y los minutos", async () => {
    render(<TimeField id="t" label="Desde las" defaultValue="08:00" />);
    await userEvent.click(screen.getByRole("button", { name: "Elegir la hora" }));
    expect(screen.getByRole("dialog", { name: "Elegir la hora" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "18" }));
    await userEvent.click(screen.getByRole("button", { name: "18:30" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Desde las")).toHaveValue("18:30");
  });

  it("una hora incompleta no se envía: pide el formato", () => {
    render(
      <form>
        <TimeField id="t" name="t" label="Hora" defaultValue="1" />
      </form>,
    );
    act(() => {
      document.querySelector("form")!.checkValidity();
    });
    expect(screen.getByText("Escribe la hora en 24 horas, ej: 14:30.")).toBeInTheDocument();
  });
});
