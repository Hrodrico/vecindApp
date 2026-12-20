import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PANEL_CLOSED_STORAGE_KEY } from "@/lib/collapsible-panels";
import { CollapsiblePanel } from "./CollapsiblePanel";

function renderGroup() {
  return render(
    <CollapsiblePanel id="dia-a-dia" title="Día a día" description="Vecinos · Directorio">
      <p>Contenido</p>
    </CollapsiblePanel>,
  );
}

function details(): HTMLDetailsElement {
  const element = screen.getByRole("region", { name: "Día a día" }).querySelector("details");
  if (!element) throw new Error("Sin <details>.");
  return element;
}

afterEach(() => {
  document.documentElement.removeAttribute("data-closed-panels");
  localStorage.clear();
});

describe("CollapsiblePanel", () => {
  it("parte abierto y dice qué secciones tiene", () => {
    renderGroup();
    expect(screen.getByRole("heading", { level: 2, name: "Día a día" })).toBeInTheDocument();
    expect(screen.getByText("Vecinos · Directorio")).toBeInTheDocument();
    expect(details().open).toBe(true);
  });

  it("muestra el ícono junto al título, sin que el lector de pantalla lo lea", () => {
    render(
      <CollapsiblePanel id="indicadores-caseta" title="Caseta" icon={<svg data-testid="icono" />}>
        <p>Contenido</p>
      </CollapsiblePanel>,
    );
    expect(screen.getByTestId("icono").parentElement).toHaveAttribute("aria-hidden");
    expect(screen.getByRole("heading", { level: 2, name: "Caseta" })).toBeInTheDocument();
  });

  it("parte cerrado si este navegador lo dejó cerrado", () => {
    document.documentElement.setAttribute("data-closed-panels", "registrar-ingreso dia-a-dia");
    renderGroup();
    expect(details().open).toBe(false);
  });

  it("recuerda que se cerró y lo olvida al abrirlo", async () => {
    renderGroup();
    act(() => {
      details().open = false;
    });
    await waitFor(() => expect(document.documentElement.getAttribute("data-closed-panels")).toBe("dia-a-dia"));
    expect(localStorage.getItem(PANEL_CLOSED_STORAGE_KEY)).toBe("dia-a-dia");

    act(() => {
      details().open = true;
    });
    await waitFor(() => expect(document.documentElement.hasAttribute("data-closed-panels")).toBe(false));
    expect(localStorage.getItem(PANEL_CLOSED_STORAGE_KEY)).toBeNull();
  });
});
