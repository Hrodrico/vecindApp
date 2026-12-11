import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NavItem } from "@/lib/navigation";
import { AppNavigation } from "./AppNavigation";

vi.mock("next/navigation", () => ({ usePathname: () => "/comunidad" }));

const items: NavItem[] = [
  { href: "/", label: "Inicio", icon: "home" },
  { href: "/visitas", label: "Visitas", icon: "visitors" },
  { href: "/estacionamientos", label: "Estacionamientos", shortLabel: "Estacionar", icon: "parking" },
  { href: "/muro", label: "Muro", icon: "wall" },
  { href: "/solicitudes", label: "Solicitudes", icon: "maintenance" },
  { href: "/mascotas", label: "Mascotas", icon: "pets" },
  { href: "/comunidad", label: "Comunidad", icon: "community" },
];

describe("AppNavigation (side)", () => {
  it("muestra todos los destinos y marca el actual", () => {
    render(<AppNavigation items={items} variant="side" />);
    expect(screen.getAllByRole("link")).toHaveLength(items.length);
    expect(screen.getByRole("link", { name: "Comunidad" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
  });

  it("comprimida, cada enlace conserva su nombre y lo muestra en un globo al pasar el mouse", async () => {
    const show = vi.fn();
    HTMLElement.prototype.showPopover = show;
    HTMLElement.prototype.hidePopover = vi.fn();
    document.documentElement.dataset.navCollapsed = "true";
    render(<AppNavigation items={items} variant="side" />);
    await userEvent.hover(screen.getByRole("link", { name: "Muro" }));
    await waitFor(() => expect(show).toHaveBeenCalled());
    delete document.documentElement.dataset.navCollapsed;
  });

  it("expandida, el nombre ya se ve y no muestra el globo", async () => {
    const show = vi.fn();
    HTMLElement.prototype.showPopover = show;
    render(<AppNavigation items={items} variant="side" />);
    await userEvent.hover(screen.getByRole("link", { name: "Muro" }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(show).not.toHaveBeenCalled();
  });
});

describe("AppNavigation (bottom)", () => {
  it("muestra las primeras pestañas y el resto en Más", async () => {
    const user = userEvent.setup();
    render(<AppNavigation items={items} variant="bottom" />);
    const more = screen.getByRole("button", { name: "Más" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    // * Cerrado, el panel queda inerte: sus enlaces no se pueden usar.
    expect(screen.getByRole("list", { name: "Más secciones", hidden: true })).toHaveAttribute("inert");

    await user.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("list", { name: "Más secciones" });
    expect(within(panel).getByRole("link", { name: "Comunidad" })).toHaveAttribute("aria-current", "page");
    expect(within(panel).getByRole("link", { name: "Mascotas" })).toBeInTheDocument();
  });

  it("se cierra con Esc y devuelve el foco a Más", async () => {
    const user = userEvent.setup();
    render(<AppNavigation items={items} variant="bottom" />);
    const more = screen.getByRole("button", { name: "Más" });
    await user.click(more);
    await user.keyboard("{Escape}");
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(more).toHaveFocus();
  });

  it("con nombre corto, el nombre accesible sigue siendo el completo", () => {
    render(<AppNavigation items={items} variant="bottom" />);
    expect(screen.getByRole("link", { name: "Estacionamientos" })).toHaveTextContent("Estacionar");
  });

  it("sin destinos de sobra no muestra Más", () => {
    render(<AppNavigation items={items.slice(0, 6)} variant="bottom" />);
    expect(screen.queryByRole("button", { name: "Más" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it("no muestra el inicio: se llega con el logo del header", () => {
    render(<AppNavigation items={items} variant="bottom" />);
    expect(screen.queryByRole("link", { name: "Inicio" })).not.toBeInTheDocument();
  });
});
