import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSearch, searchEntries, type AdminSearchEntry } from "./AdminSearch";

const entries: AdminSearchEntry[] = [
  { label: "Muro", path: "Configuración › Módulos", keywords: "avisa del próximo evento", href: "#modulo-wall" },
  { label: "Al celular", path: "Configuración › Avisos", href: "#modulo-push" },
  { label: "Avisos por correo", path: "Configuración › Avisos", href: "#modulo-email" },
  { label: "Auditoría", path: "Configuración", keywords: "avisos borrados", href: "/administracion/auditoria" },
];

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

describe("searchEntries", () => {
  it("primero por nombre, después por menú y al final por la explicación", () => {
    expect(searchEntries(entries, "avisos").map((entry) => entry.label)).toEqual([
      "Avisos por correo",
      "Al celular",
      "Auditoría",
    ]);
  });

  it("sin tildes ni mayúsculas", () => {
    expect(searchEntries(entries, "AUDITORIA").map((entry) => entry.label)).toEqual(["Auditoría"]);
  });
});

describe("AdminSearch", () => {
  it("al elegir una opción la muestra, aunque su panel esté cerrado, y borra la búsqueda", async () => {
    const user = userEvent.setup();
    render(
      <AdminSearch entries={entries}>
        <details data-testid="panel">
          <summary>Configuración</summary>
          <p id="modulo-email">Avisos por correo</p>
          <button type="button" role="switch" aria-checked aria-labelledby="modulo-email" />
        </details>
      </AdminSearch>,
    );
    await user.type(screen.getByRole("searchbox", { name: "Buscar una opción" }), "correo");
    expect(screen.getByTestId("panel")).not.toBeVisible();
    await user.click(screen.getByRole("link", { name: /Avisos por correo/ }));

    await waitFor(() => expect(screen.getByRole("switch", { name: "Avisos por correo" })).toHaveFocus());
    expect(screen.getByTestId("panel")).toHaveAttribute("open");
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  it("si no encuentra nada, lo dice", async () => {
    render(<AdminSearch entries={entries}>Paneles</AdminSearch>);
    await userEvent.type(screen.getByRole("searchbox"), "piscina");
    expect(screen.getByText("No encontramos esa opción")).toBeVisible();
  });
});
