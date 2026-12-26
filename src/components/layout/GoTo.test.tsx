import { render, screen } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GoTo } from "./GoTo";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

describe("GoTo", () => {
  beforeEach(() => router.replace.mockClear());

  it("lleva a la otra pantalla y muestra lo de adentro mientras tanto", () => {
    render(<GoTo href="/turno">Cargando</GoTo>);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/turno");
    expect(screen.getByText("Cargando")).toBeInTheDocument();
  });

  it("no lo repite cuando la página oculta vuelve a mostrarse, salvo en una petición nueva", () => {
    const page = (mode: "visible" | "hidden", request: string) => (
      <Activity mode={mode}>
        <GoTo key={request} href="/turno" />
      </Activity>
    );
    const { rerender } = render(page("visible", "1"));
    rerender(page("hidden", "1"));
    rerender(page("visible", "1"));
    expect(router.replace).toHaveBeenCalledTimes(1);
    rerender(page("visible", "2"));
    expect(router.replace).toHaveBeenCalledTimes(2);
  });
});
