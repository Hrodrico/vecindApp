import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ADMIN_CLOSED_STORAGE_KEY } from "@/lib/admin-groups";
import { AdminGroup } from "./AdminGroup";

function renderGroup() {
  return render(
    <AdminGroup id="dia-a-dia" title="Día a día" sections={["Vecinos", "Directorio"]}>
      <p>Contenido</p>
    </AdminGroup>,
  );
}

function details(): HTMLDetailsElement {
  const element = screen.getByRole("region", { name: "Día a día" }).querySelector("details");
  if (!element) throw new Error("Sin <details>.");
  return element;
}

afterEach(() => {
  document.documentElement.removeAttribute("data-admin-closed");
  localStorage.clear();
});

describe("AdminGroup", () => {
  it("parte abierto y dice qué secciones tiene", () => {
    renderGroup();
    expect(screen.getByRole("heading", { level: 2, name: "Día a día" })).toBeInTheDocument();
    expect(screen.getByText("Vecinos · Directorio")).toBeInTheDocument();
    expect(details().open).toBe(true);
  });

  it("parte cerrado si este navegador lo dejó cerrado", () => {
    document.documentElement.setAttribute("data-admin-closed", "configuracion dia-a-dia");
    renderGroup();
    expect(details().open).toBe(false);
  });

  it("recuerda que se cerró y lo olvida al abrirlo", async () => {
    renderGroup();
    act(() => {
      details().open = false;
    });
    await waitFor(() => expect(document.documentElement.getAttribute("data-admin-closed")).toBe("dia-a-dia"));
    expect(localStorage.getItem(ADMIN_CLOSED_STORAGE_KEY)).toBe("dia-a-dia");

    act(() => {
      details().open = true;
    });
    await waitFor(() => expect(document.documentElement.hasAttribute("data-admin-closed")).toBe(false));
    expect(localStorage.getItem(ADMIN_CLOSED_STORAGE_KEY)).toBeNull();
  });
});
