import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { DismissibleNotice } from "./DismissibleNotice";

afterEach(() => sessionStorage.clear());

const notice = () => (
  <DismissibleNotice storageKey="prueba" dismissLabel="Ocultar aviso">
    Falta el correo
  </DismissibleNotice>
);

describe("DismissibleNotice", () => {
  it("se muestra hasta que la persona lo oculta con la X", async () => {
    render(notice());
    expect(screen.getByRole("status")).toHaveTextContent("Falta el correo");
    await userEvent.click(screen.getByRole("button", { name: "Ocultar aviso" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("sigue oculto en esta sesión del navegador", () => {
    sessionStorage.setItem("aviso-oculto:prueba", "1");
    render(notice());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("reaparece en una sesión nueva", () => {
    act(() => sessionStorage.clear());
    render(notice());
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
