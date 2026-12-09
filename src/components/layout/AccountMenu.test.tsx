import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccountMenu, initials } from "./AccountMenu";

const units = [
  { value: "a", label: "Casa 1" },
  { value: "b", label: "Casa 2" },
];

describe("AccountMenu", () => {
  it("muestra a la persona y permite cerrar sesión", () => {
    render(
      <AccountMenu
        profileHref="/perfil"
        name="Vecina Demo"
        subtitle="Casa 1"
        units={units.slice(0, 1)}
        currentUnitId="a"
        unitAction={vi.fn()}
        signOutAction={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Cuenta de Vecina Demo, Casa 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver perfil" })).toHaveAttribute("href", "/perfil");
    expect(screen.getByText("VD")).toBeInTheDocument();
  });

  it("las iniciales salen de las dos primeras palabras del nombre", () => {
    expect(initials("Rodrigo Raggi Palma")).toBe("RR");
    expect(initials("  ana  ")).toBe("A");
  });

  it("solo ofrece cambiar de vivienda a quien tiene más de una", () => {
    const { rerender } = render(
      <AccountMenu
        profileHref="/perfil"
        name="Vecina Demo"
        subtitle="Casa 1"
        units={units.slice(0, 1)}
        unitAction={vi.fn()}
        signOutAction={vi.fn()}
      />,
    );
    expect(screen.queryByLabelText("Vivienda")).not.toBeInTheDocument();

    rerender(
      <AccountMenu
        profileHref="/perfil"
        name="Vecina Demo"
        subtitle="Casa 1"
        units={units}
        currentUnitId="b"
        unitAction={vi.fn()}
        signOutAction={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Vivienda")).toHaveValue("b");
    expect(screen.getByRole("button", { name: "Cambiar de vivienda" })).toBeInTheDocument();
  });

  it("se cierra al tocar fuera o con Esc", async () => {
    const { container } = render(
      <AccountMenu
        profileHref="/perfil"
        name="Vecina Demo"
        subtitle="Casa 1"
        units={units.slice(0, 1)}
        unitAction={vi.fn()}
        signOutAction={vi.fn()}
      />,
    );
    const details = container.querySelector("details");
    const open = async () => {
      fireEvent.click(screen.getByLabelText("Cuenta de Vecina Demo, Casa 1"));
      await waitFor(() => expect(details).toHaveAttribute("open"));
      // * El evento toggle llega después del clic: se espera a que el menú sepa que está abierto.
      await new Promise((resolve) => setTimeout(resolve, 0));
    };

    await open();
    fireEvent.pointerDown(document.body);
    expect(details).not.toHaveAttribute("open");

    await open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(details).not.toHaveAttribute("open");
  });
});

describe("AccountMenu en la caseta", () => {
  const base = {
    name: "Conserjería",
    subtitle: "Conserjería",
    units: [],
    unitAction: vi.fn(),
    signOutAction: vi.fn(),
    profileHref: "/perfil",
  };

  it("con alguien de turno, ofrece terminar el turno", () => {
    render(<AccountMenu {...base} finishShiftAction={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Terminar mi turno", hidden: true })).toBeInTheDocument();
  });

  it("antes de cerrar sesión explica la consecuencia y pide confirmar", () => {
    render(<AccountMenu {...base} signOutWarning="El siguiente necesitará el código del correo." />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión", hidden: true }));
    expect(screen.getByText("El siguiente necesitará el código del correo.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sí, cerrar sesión", hidden: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar", hidden: true }));
    expect(screen.queryByText("El siguiente necesitará el código del correo.")).not.toBeInTheDocument();
  });
});
