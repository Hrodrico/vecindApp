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

  it("convierte sin correr el día", () => {
    expect(valueOf(dateOf("2026-03-01")!)).toBe("2026-03-01");
    expect(dateOf("2026-02-30")).toBeUndefined();
  });
});
