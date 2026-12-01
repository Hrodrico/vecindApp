import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModuleToggleList, type ModuleToggleItem } from "./ModuleToggleList";

const items: ModuleToggleItem[] = [
  { key: "parking", label: "Estacionamientos", description: "Reservas de visitas.", enabled: true },
  { key: "wall", label: "Muro", description: "Noticias.", enabled: false },
];

describe("ModuleToggleList", () => {
  it("muestra un interruptor por módulo con su estado", () => {
    render(<ModuleToggleList items={items} toggleAction={vi.fn()} />);
    expect(screen.getByRole("switch", { name: "Estacionamientos" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "Muro" })).toHaveAttribute("aria-checked", "false");
  });

  it("envía el estado contrario al actual", () => {
    render(<ModuleToggleList items={items} toggleAction={vi.fn()} />);
    const form = screen.getByRole("switch", { name: "Estacionamientos" }).closest("form");
    const data = new FormData(form ?? undefined);
    expect(Object.fromEntries(data)).toEqual({ key: "parking", enabled: "false" });
  });

  it("bloquea una sección cuyo módulo está apagado y explica por qué", () => {
    render(
      <ModuleToggleList
        items={[
          { key: "community", label: "Comunidad", description: "Directorio.", enabled: false },
          {
            key: "communityDocuments",
            label: "Documentos",
            description: "Reglamento.",
            enabled: false,
            parentLabel: "Comunidad",
            locked: true,
          },
        ]}
        toggleAction={vi.fn()}
      />,
    );
    expect(screen.getByRole("switch", { name: "Documentos" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Comunidad" })).toBeEnabled();
    expect(screen.getByText("Apagada porque Comunidad está apagado")).toBeInTheDocument();
  });
});
