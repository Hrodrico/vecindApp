import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PendingContent, PendingLink, PendingNavigation } from "./PendingNavigation";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

describe("PendingNavigation", () => {
  beforeEach(() => push.mockReset());

  it("dentro de PendingNavigation, el clic navega con el router (para mostrar la carga)", () => {
    render(
      <PendingNavigation>
        <PendingLink href="/muro?etiqueta=navidad">Navidad</PendingLink>
        <PendingContent fallback={<p>Cargando…</p>}>
          <p>Publicaciones</p>
        </PendingContent>
      </PendingNavigation>,
    );
    expect(screen.getByRole("link", { name: "Navidad" })).toHaveAttribute("href", "/muro?etiqueta=navidad");
    fireEvent.click(screen.getByRole("link", { name: "Navidad" }));
    expect(push).toHaveBeenCalledWith("/muro?etiqueta=navidad");
    expect(screen.getByText("Publicaciones")).toBeInTheDocument();
  });

  it("Ctrl/Cmd-clic queda para el navegador (abrir en otra pestaña)", () => {
    render(
      <PendingNavigation>
        <PendingLink href="/muro?pagina=2">2</PendingLink>
      </PendingNavigation>,
    );
    fireEvent.click(screen.getByRole("link", { name: "2" }), { metaKey: true });
    fireEvent.click(screen.getByRole("link", { name: "2" }), { ctrlKey: true });
    expect(push).not.toHaveBeenCalled();
  });

  it("fuera de PendingNavigation es un enlace común y el contenido se muestra", () => {
    render(
      <>
        <PendingLink href="/muro">Todo</PendingLink>
        <PendingContent fallback={<p>Cargando…</p>}>
          <p>Publicaciones</p>
        </PendingContent>
      </>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Todo" }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByText("Cargando…")).not.toBeInTheDocument();
  });
});
