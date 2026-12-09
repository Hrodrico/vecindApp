import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Tooltip } from "./Tooltip";

// * jsdom no tiene la API de popover: se simula para ver cuándo se abre y se cierra.
const show = vi.fn();
const hide = vi.fn();
beforeEach(() => {
  show.mockClear();
  hide.mockClear();
  HTMLElement.prototype.showPopover = show;
  HTMLElement.prototype.hidePopover = hide;
});

describe("Tooltip", () => {
  it("con el mouse aparece tras una pausa y se cierra con Esc", async () => {
    render(
      <Tooltip label="Marcar todas como leídas">
        <button type="button" aria-label="Marcar todas como leídas">
          ✓✓
        </button>
      </Tooltip>,
    );
    await userEvent.hover(screen.getByRole("button"));
    expect(show).not.toHaveBeenCalled();
    await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it("si repite el nombre del botón, el lector de pantalla no lo lee dos veces", () => {
    render(
      <Tooltip label="Ver todas">
        <button type="button" aria-label="Ver todas" />
      </Tooltip>,
    );
    const button = screen.getByRole("button", { name: "Ver todas" });
    expect(button).not.toHaveAccessibleDescription();
    expect(screen.getByText("Ver todas", { selector: "[popover]" })).toHaveAttribute("aria-hidden", "true");
  });

  it("si dice otra cosa, queda como la descripción del botón", () => {
    render(
      <Tooltip label="Expandir menú" describes>
        <button type="button" aria-label="Menú lateral" />
      </Tooltip>,
    );
    expect(screen.getByRole("button", { name: "Menú lateral" })).toHaveAccessibleDescription("Expandir menú");
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent("Expandir menú");
  });

  it("deshabilitado no aparece", async () => {
    render(
      <Tooltip label="Muro" disabled>
        <button type="button">Muro</button>
      </Tooltip>,
    );
    await userEvent.hover(screen.getByRole("button", { name: "Muro" }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(show).not.toHaveBeenCalled();
  });
});
