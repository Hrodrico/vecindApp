import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CommunityDirectory } from "@/types/content";
import { DirectoryEditor } from "./DirectoryEditor";
import type { DirectoryActions } from "./types";

const directory: CommunityDirectory = {
  groups: [
    {
      id: "g1",
      key: "committee",
      title: "Comité",
      email: "comite@example.com",
      contacts: [
        { id: "c1", name: "Ana Demo", role: "Presidenta" },
        { id: "c2", name: "Beto Demo", role: "Tesorero" },
      ],
    },
    {
      id: "g2",
      title: "Conserjería",
      phone: "+56 9 0000 0002",
      contacts: [{ id: "c3", name: "Caseta Demo", role: "Turno día" }],
    },
  ],
  bankAccount: {
    holder: "Condominio",
    taxId: "11.111.111-1",
    bank: "Banco",
    accountType: "Corriente",
    accountNumber: "1",
  },
  links: [{ id: "l1", label: "Reglamento", url: "https://example.com/r" }],
  notes: [{ id: "n1", title: "Horarios", text: "De 9 a 18" }],
};

const action = vi.fn(async () => ({ status: "idle" as const }));
const actions: DirectoryActions = {
  saveGroup: action,
  deleteGroup: action,
  saveContact: action,
  deleteContact: action,
  moveContact: action,
  saveLink: action,
  deleteLink: action,
  saveNote: action,
  deleteNote: action,
  saveBankAccount: action,
};

describe("DirectoryEditor", () => {
  it("la administración ve todo: cuenta, enlaces y agregar o quitar", () => {
    render(<DirectoryEditor directory={directory} access="full" committeeKey="committee" actions={actions} />);
    expect(screen.getByRole("heading", { name: "Cuenta del condominio" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Documentos y formularios" })).toBeInTheDocument();
    expect(screen.getByText("Agregar grupo", { selector: "summary > span" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar contacto Ana Demo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre del grupo", { selector: "#grupo-g1-title" })).toHaveValue("Comité");
  });

  it("el grupo del comité no se borra; los demás sí", () => {
    render(<DirectoryEditor directory={directory} access="full" committeeKey="committee" actions={actions} />);
    expect(screen.queryByRole("button", { name: "Borrar grupo Comité" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Borrar grupo Conserjería" })).toBeInTheDocument();
  });

  it("el comité solo ve lo simple: sin cuenta, enlaces, nombres, correos ni borrar", () => {
    render(<DirectoryEditor directory={directory} access="basic" committeeKey="committee" actions={actions} />);
    expect(screen.queryByRole("heading", { name: "Cuenta del condominio" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Documentos y formularios" })).not.toBeInTheDocument();
    expect(screen.queryByText("Agregar grupo", { selector: "summary > span" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quitar contacto/ })).not.toBeInTheDocument();
    const committee = screen.getByRole("region", { name: "Comité" });
    expect(within(committee).queryByLabelText("Nombre")).not.toBeInTheDocument();
    expect(within(committee).queryByLabelText(/Correo/)).not.toBeInTheDocument();
    expect(within(committee).getAllByLabelText(/Teléfono/).length).toBeGreaterThan(0);
    // * La información útil: solo su texto.
    expect(screen.queryByLabelText("Título")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Texto")).toHaveValue("De 9 a 18");
  });

  it("ordena con flechas: no sube el primero ni baja el último", () => {
    render(<DirectoryEditor directory={directory} access="basic" committeeKey="committee" actions={actions} />);
    expect(screen.getByRole("button", { name: "Subir a Ana Demo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar a Ana Demo" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bajar a Beto Demo" })).toBeDisabled();
  });

  it("con un solo contacto no hay flechas para ordenar", () => {
    render(<DirectoryEditor directory={directory} access="basic" committeeKey="committee" actions={actions} />);
    expect(screen.queryByRole("button", { name: /a Caseta Demo$/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bajar a Ana Demo" })).toBeInTheDocument();
  });

  it("editar lleva el lápiz y su nombre accesible aunque en el celular solo se vea el ícono", () => {
    render(<DirectoryEditor directory={directory} access="full" committeeKey="committee" actions={actions} />);
    const edit = document.querySelector('summary[aria-label="Editar Ana Demo"]');
    expect(edit).not.toBeNull();
    expect(edit?.querySelector("svg")).toHaveAttribute("aria-hidden");
    expect(edit).toHaveTextContent("Editar");
  });
});
