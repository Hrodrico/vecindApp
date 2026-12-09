import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HiddenOnPaths } from "./HiddenOnPaths";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

describe("HiddenOnPaths", () => {
  it("muestra el contenido fuera de las pantallas enfocadas", () => {
    pathname.value = "/visitas";
    render(<HiddenOnPaths paths={["/turno"]}>Menú</HiddenOnPaths>);
    expect(screen.getByText("Menú")).toBeInTheDocument();
  });

  it("lo oculta en una pantalla enfocada", () => {
    pathname.value = "/turno";
    render(<HiddenOnPaths paths={["/turno"]}>Menú</HiddenOnPaths>);
    expect(screen.queryByText("Menú")).not.toBeInTheDocument();
  });
});
