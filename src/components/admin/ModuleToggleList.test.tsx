import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModuleToggleList, type ModuleToggleGroup } from "./ModuleToggleList";

const items: ModuleToggleGroup[] = [
  { key: "parking", label: "Estacionamientos", description: "Reservas de visitas.", enabled: true },
  { key: "wall", label: "Muro", description: "Noticias.", enabled: false },
];

const community = (overrides: Partial<ModuleToggleGroup> = {}): ModuleToggleGroup => ({
  key: "community",
  label: "Comunidad",
  description: "Directorio.",
  enabled: false,
  sections: [
    {
      key: "communityDocuments",
      label: "Documentos",
      description: "Reglamento.",
      enabled: false,
      parentLabel: "Comunidad",
      locked: true,
      children: <p>Algo más</p>,
    },
  ],
  ...overrides,
});

describe("ModuleToggleList", () => {
  it("muestra un interruptor por módulo con su estado", () => {
    render(<ModuleToggleList items={items} toggleAction={vi.fn()} />);
    expect(screen.getByRole("switch", { name: "Estacionamientos" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "Muro" })).toHaveAttribute("aria-checked", "false");
    // * Sin secciones, no hay desplegable.
    expect(screen.queryByText(/Secciones/)).not.toBeInTheDocument();
  });

  it("envía el estado contrario al actual", () => {
    render(<ModuleToggleList items={items} toggleAction={vi.fn()} />);
    const form = screen.getByRole("switch", { name: "Estacionamientos" }).closest("form");
    const data = new FormData(form ?? undefined);
    expect(Object.fromEntries(data)).toEqual({ key: "parking", enabled: "false" });
  });

  it("agrupa las secciones en un desplegable que parte cerrado", () => {
    render(<ModuleToggleList items={[community()]} toggleAction={vi.fn()} />);
    const summary = screen.getByText("Secciones (1)");
    expect(summary).toHaveAccessibleName("Secciones de Comunidad (1)");
    expect(summary.closest("details")).not.toHaveAttribute("open");
  });

  it("parte abierto si tiene algo pendiente, con lo que acompaña a la sección", () => {
    render(<ModuleToggleList items={[community({ open: true })]} toggleAction={vi.fn()} />);
    const details = screen.getByText("Secciones (1)").closest("details");
    expect(details).toHaveAttribute("open");
    expect(within(details as HTMLElement).getByText("Algo más")).toBeInTheDocument();
  });

  it("bloquea una sección cuyo módulo está apagado y explica por qué", () => {
    render(<ModuleToggleList items={[community({ open: true })]} toggleAction={vi.fn()} />);
    expect(screen.getByRole("switch", { name: "Documentos" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Comunidad" })).toBeEnabled();
    expect(screen.getByText("Apagada porque Comunidad está apagado")).toBeInTheDocument();
  });
});
