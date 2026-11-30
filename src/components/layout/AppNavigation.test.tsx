import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NavItem } from "@/lib/navigation";
import { AppNavigation } from "./AppNavigation";

vi.mock("next/navigation", () => ({ usePathname: () => "/estacionamientos" }));

const items: NavItem[] = [
  { href: "/", label: "Inicio", icon: "home" },
  { href: "/estacionamientos", label: "Estacionamientos", icon: "parking" },
];

describe.each(["tabs", "bar"] as const)("AppNavigation (%s)", (variant) => {
  it("marca como actual la sección de la ruta", () => {
    render(<AppNavigation items={items} variant={variant} />);
    expect(screen.getByRole("link", { name: "Estacionamientos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
  });
});
