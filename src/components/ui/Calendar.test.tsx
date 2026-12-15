import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Calendar, dateOf, valueOf } from "./Calendar";

describe("Calendar", () => {
  it("muestra el mes del día elegido en español, con la semana desde el lunes", () => {
    const { container } = render(<Calendar value="2026-12-15" onSelect={() => {}} />);
    expect(screen.getByRole("grid", { name: "diciembre 2026" })).toBeInTheDocument();
    expect(container.querySelector("th")).toHaveAttribute("aria-label", "lunes");
    expect(screen.getByRole("button", { name: /15 de diciembre de 2026, seleccionado/ })).toBeInTheDocument();
  });

  it("entrega el día tocado como AAAA-MM-DD", async () => {
    const onSelect = vi.fn();
    render(<Calendar value="2026-12-15" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: /^lunes, 7 de diciembre de 2026/ }));
    expect(onSelect).toHaveBeenCalledWith("2026-12-07");
  });

  it("no deja elegir fuera del rango ni pasar al mes siguiente si no hay días", async () => {
    const onSelect = vi.fn();
    render(<Calendar value="" onSelect={onSelect} today="2026-12-15" max="2026-12-15" />);
    const tomorrow = screen.getByRole("button", { name: /16 de diciembre de 2026/ });
    expect(tomorrow).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ir al mes siguiente" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: /^Hoy, martes, 15 de diciembre/ })).toBeInTheDocument();
  });

  it("al tocar el mes muestra los 12 meses y vuelve a los días del elegido", async () => {
    const onSelect = vi.fn();
    render(<Calendar value="2026-12-15" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: /^Elegir el mes/ }));
    expect(screen.getByRole("group", { name: "Meses de 2026" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "dic" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Año anterior" }));
    await userEvent.click(screen.getByRole("button", { name: "mar" }));
    expect(screen.getByRole("grid", { name: "marzo 2025" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^miércoles, 12 de marzo de 2025/ }));
    expect(onSelect).toHaveBeenCalledWith("2025-03-12");
  });

  it("en la grilla, los meses y años fuera del rango no se pueden elegir", async () => {
    render(<Calendar value="" onSelect={() => {}} today="2026-12-15" min="2026-11-10" max="2026-12-15" />);
    await userEvent.click(screen.getByRole("button", { name: /^Elegir el mes/ }));
    expect(screen.getByRole("button", { name: "oct" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "nov" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Año siguiente" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Año anterior" })).toBeDisabled();
  });

  it("convierte sin correr el día", () => {
    expect(valueOf(dateOf("2026-03-01")!)).toBe("2026-03-01");
    expect(dateOf("2026-02-30")).toBeUndefined();
  });
});
