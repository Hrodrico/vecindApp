import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShiftChip } from "./ShiftChip";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  vi.useRealTimers();
  refresh.mockClear();
});

describe("ShiftChip", () => {
  it("muestra el primer nombre de quien está de turno y lleva a cambiar de conserje", () => {
    render(<ShiftChip href="/turno" name="Juan Carlos Pérez" />);
    const link = screen.getByRole("link", { name: "De turno: Juan Carlos Pérez. Cambiar de conserje" });
    expect(link).toHaveAttribute("href", "/turno");
    expect(link).toHaveTextContent("Juan");
    expect(link).toHaveAttribute("data-shift", "identified");
  });

  it("sin nadie identificado, lo advierte e invita a identificarse", () => {
    render(<ShiftChip href="/turno" name={null} />);
    const link = screen.getByRole("link", { name: "Nadie se identificó en la caseta. Identificarme" });
    expect(link).toHaveTextContent("Sin identificar");
    expect(link).toHaveAttribute("data-shift", "unidentified");
  });

  it("desde 5 minutos antes avisa a qué hora termina el turno", () => {
    vi.useFakeTimers({ now: new Date("2026-12-09T10:57:00Z") });
    render(<ShiftChip href="/turno" name="Ana Soto" endsAt="2026-12-09T11:00:00Z" endsLabel="08:00" />);
    const link = screen.getByRole("link", {
      name: "De turno: Ana Soto. Tu turno termina a las 08:00. Cambiar de conserje",
    });
    expect(link).toHaveTextContent("Ana · hasta 08:00");
    expect(link).toHaveAttribute("data-shift", "ending");
  });

  it("al llegar la hora del cambio, recarga para mostrar que el turno se cerró", () => {
    vi.useFakeTimers({ now: new Date("2026-12-09T10:59:50Z") });
    render(<ShiftChip href="/turno" name="Ana Soto" endsAt="2026-12-09T11:00:00Z" endsLabel="08:00" />);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(15_000);
    expect(refresh).toHaveBeenCalled();
  });
});
