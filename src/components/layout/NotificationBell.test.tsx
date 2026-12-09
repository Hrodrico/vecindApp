import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NotificationBell } from "./NotificationBell";

describe("NotificationBell", () => {
  it("lleva a las notificaciones y dice cuántas faltan por leer", () => {
    render(<NotificationBell href="/notificaciones" badge="3" label="Notificaciones, 3 sin leer" />);
    const link = screen.getByRole("link", { name: "Notificaciones, 3 sin leer" });
    expect(link).toHaveAttribute("href", "/notificaciones");
    expect(link).toHaveTextContent("3");
  });

  it("sin no leídas no muestra el globo", () => {
    render(<NotificationBell href="/notificaciones" badge={null} label="Notificaciones" />);
    expect(screen.getByRole("link", { name: "Notificaciones" })).toHaveTextContent("");
  });
});
