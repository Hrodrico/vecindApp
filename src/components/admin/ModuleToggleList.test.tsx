import { fireEvent, render, screen, within } from "@testing-library/react";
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
  it("con subtítulo, el interruptor se nombra solo con el título", () => {
    render(
      <ModuleToggleList
        items={[
          {
            key: "loginTotp",
            label: "App de códigos",
            subtitle: "Segundo factor",
            description: "Más seguridad.",
            enabled: false,
          },
        ]}
        toggleAction={vi.fn()}
      />,
    );
    expect(screen.getByRole("switch", { name: "App de códigos" })).toBeInTheDocument();
    expect(screen.getByText("Segundo factor")).toBeInTheDocument();
  });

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

  it("pide confirmar antes de apagar una opción que lo exige, y no al encenderla", () => {
    const totp = {
      key: "loginTotp",
      label: "App de códigos",
      description: "Segundo factor.",
      confirmOff: "3 personas la usan. ¿Apagarla?",
    };
    const { rerender } = render(<ModuleToggleList items={[{ ...totp, enabled: true }]} toggleAction={vi.fn()} />);
    const toggle = screen.getByRole("switch", { name: "App de códigos" });
    // * Encendida: el interruptor no envía, abre el aviso.
    expect(toggle.closest("form")).toBeNull();
    expect(screen.queryByText("3 personas la usan. ¿Apagarla?")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("3 personas la usan. ¿Apagarla?")).toHaveFocus();
    const form = screen.getByRole("button", { name: "Apagar" }).closest("form");
    expect(Object.fromEntries(new FormData(form ?? undefined))).toEqual({ key: "loginTotp", enabled: "false" });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("button", { name: "Apagar" })).not.toBeInTheDocument();

    // * Apagada: se enciende de inmediato.
    rerender(<ModuleToggleList items={[{ ...totp, enabled: false }]} toggleAction={vi.fn()} />);
    expect(screen.getByRole("switch", { name: "App de códigos" }).closest("form")).not.toBeNull();
  });
});
