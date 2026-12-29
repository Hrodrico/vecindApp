import { afterEach, describe, expect, it } from "vitest";
import { waitFor } from "@testing-library/react";
import { keepFocus } from "./keep-focus";

function setup() {
  document.body.innerHTML = `<main><section id="lista"><ul><li id="fila"><button id="borrar">Borrar</button></li></ul></section><button id="otro">Otro</button></main>`;
  const get = (id: string) => document.getElementById(id) as HTMLElement;
  get("borrar").focus();
  return get;
}

afterEach(() => {
  document.dispatchEvent(new Event("pointerdown"));
  document.body.innerHTML = "";
});

describe("keepFocus", () => {
  it("si el botón desaparece, el foco va a su sección", async () => {
    const get = setup();
    const restore = keepFocus();
    restore();
    get("fila").remove();
    await waitFor(() => expect(get("lista")).toHaveFocus());
    expect(get("lista")).toHaveAttribute("tabindex", "-1");
  });

  it("si solo estuvo deshabilitado, vuelve al botón", async () => {
    const get = setup();
    const button = get("borrar") as HTMLButtonElement;
    const restore = keepFocus();
    button.blur();
    button.disabled = true;
    restore();
    expect(document.body).toHaveFocus();
    button.disabled = false;
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("si el foco pasa a otro botón y ese también desaparece, va a la sección", async () => {
    const get = setup();
    get("fila").insertAdjacentHTML("beforeend", `<button id="menu">Más opciones</button>`);
    const restore = keepFocus();
    restore();
    get("menu").focus();
    get("borrar").remove();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(get("menu")).toHaveFocus();
    get("fila").remove();
    await waitFor(() => expect(get("lista")).toHaveFocus());
  });

  it("no lo mueve si ya está en otro lado", async () => {
    const get = setup();
    const restore = keepFocus();
    get("otro").focus();
    restore();
    get("fila").remove();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(get("otro")).toHaveFocus();
  });
});
