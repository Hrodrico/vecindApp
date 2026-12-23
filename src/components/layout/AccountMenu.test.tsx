import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountMenu, initials } from "./AccountMenu";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  vi.useRealTimers();
  refresh.mockClear();
});

const units = [
  { value: "a", label: "Casa 1" },
  { value: "b", label: "Casa 2" },
];

describe("AccountMenu", () => {
  it("muestra a la persona y permite cerrar sesión", () => {
    render(
      <AccountMenu
        profileHref="/perfil"
        helpHref="/ayuda"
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
    expect(screen.getByRole("link", { name: "Ayuda" })).toHaveAttribute("href", "/ayuda");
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
        helpHref="/ayuda"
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
        helpHref="/ayuda"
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
        helpHref="/ayuda"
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
    helpHref: "/ayuda",
  };

  it("con alguien de turno, ofrece terminar el turno", () => {
    render(<AccountMenu {...base} finishShiftAction={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Terminar mi turno", hidden: true })).toBeInTheDocument();
  });

  it("antes de cerrar sesión explica la consecuencia y pide confirmar", () => {
    render(
      <AccountMenu
        {...base}
        signOutWarning={{ title: "¿Cerrar sesión?", text: "El siguiente necesitará el código." }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión", hidden: true }));
    expect(screen.getByText("¿Cerrar sesión?")).toBeInTheDocument();
    expect(screen.getByText("El siguiente necesitará el código.").closest("[data-severity]")).toHaveAttribute(
      "data-severity",
      "warning",
    );
    expect(screen.getByRole("button", { name: "Sí, cerrar sesión", hidden: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar", hidden: true }));
    expect(screen.queryByText("El siguiente necesitará el código.")).not.toBeInTheDocument();
  });

  const shift = { href: "/turno", unidentifiedText: "Quedará como Conserjería." };

  it("el botón muestra a quien está de turno y el menú, hasta qué hora", () => {
    render(
      <AccountMenu
        {...base}
        finishShiftAction={vi.fn()}
        shift={{ ...shift, name: "Juan Carlos Pérez", endsLabel: "20:00" }}
      />,
    );
    const summary = screen.getByLabelText("De turno: Juan Carlos Pérez. Cuenta de Conserjería");
    expect(summary).toHaveTextContent("Juan");
    expect(summary).toHaveAttribute("data-shift", "identified");
    expect(screen.getByText("De turno hasta las 20:00")).toBeInTheDocument();
    expect(screen.getByText("JC")).toBeInTheDocument();
  });

  it("sin nadie identificado, lo advierte e invita a identificarse", () => {
    render(<AccountMenu {...base} shift={{ ...shift, name: null }} />);
    const summary = screen.getByLabelText("Nadie se identificó en la caseta. Cuenta de Conserjería");
    expect(summary).toHaveTextContent("Sin identificar");
    expect(summary).toHaveAttribute("data-shift", "unidentified");
    expect(screen.getByRole("link", { name: "Identificarme", hidden: true })).toHaveAttribute("href", "/turno");
    expect(screen.getByText("Quedará como Conserjería.")).toBeInTheDocument();
  });

  it("desde 5 minutos antes avisa a qué hora termina y, al llegar la hora, recarga", () => {
    vi.useFakeTimers({ now: new Date("2026-12-09T10:57:00Z") });
    render(
      <AccountMenu
        {...base}
        shift={{ ...shift, name: "Ana Soto", endsAt: "2026-12-09T11:00:00Z", endsLabel: "08:00" }}
      />,
    );
    const summary = screen.getByLabelText("De turno: Ana Soto, hasta las 08:00. Cuenta de Conserjería");
    expect(summary).toHaveTextContent("hasta 08:00");
    expect(summary).toHaveAttribute("data-shift", "ending");
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3 * 60_000));
    expect(refresh).toHaveBeenCalled();
  });
});
