import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HelpTip } from "./HelpTip";

// * jsdom no tiene la API de popover: se simula para ver cuándo se abre y se cierra.
const show = vi.fn();
const hide = vi.fn();
beforeEach(() => {
  show.mockClear();
  hide.mockClear();
  HTMLElement.prototype.showPopover = show;
  HTMLElement.prototype.hidePopover = hide;
});

const button = () => screen.getByRole("button", { name: "Más información: Muro" });
const tip = () => screen.getByText("Apagado, se conservan.");
/** Lo que haría el navegador al abrir o cerrar el globo. */
const toggled = (newState: "open" | "closed") =>
  fireEvent(tip(), Object.assign(new Event("toggle"), { newState, oldState: newState === "open" ? "closed" : "open" }));

describe("HelpTip", () => {
  it("se abre al tocarlo, también en pantallas táctiles, y se cierra al tocarlo de nuevo", () => {
    render(<HelpTip about="Muro" text="Apagado, se conservan." />);
    expect(button()).toHaveAttribute("aria-expanded", "false");
    fireEvent.pointerDown(button(), { pointerType: "touch" });
    fireEvent.click(button(), { detail: 1 });
    expect(show).toHaveBeenCalledTimes(1);
    toggled("open");
    expect(button()).toHaveAttribute("aria-expanded", "true");

    fireEvent.pointerDown(button(), { pointerType: "touch" });
    fireEvent.click(button(), { detail: 1 });
    expect(hide).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("con el teclado, Enter lo abre y lo cierra", async () => {
    render(<HelpTip about="Muro" text="Apagado, se conservan." />);
    button().focus();
    await userEvent.keyboard("{Enter}");
    expect(show).toHaveBeenCalledTimes(1);
    toggled("open");
    await userEvent.keyboard("{Enter}");
    expect(hide).toHaveBeenCalled();
  });

  it("con el mouse basta pasar por encima y se cierra al salir", async () => {
    render(<HelpTip about="Muro" text="Apagado, se conservan." />);
    await userEvent.hover(button());
    await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
    toggled("open");
    await userEvent.unhover(button());
    await waitFor(() => expect(hide).toHaveBeenCalledTimes(1));
  });
});
