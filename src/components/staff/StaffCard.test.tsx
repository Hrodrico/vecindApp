import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StaffCard, type StaffItem } from "./StaffCard";

const person: StaffItem = {
  id: "conserje",
  name: "Zoe Conserje",
  roleLabel: "Conserjería",
  contact: "zoe@demo.invalid",
  signIn: { label: "Nunca ha ingresado", signedIn: false },
  fields: {
    name: "Zoe Conserje",
    email: "zoe@demo.invalid",
    phone: "",
    rut: "",
    foreignDocument: "",
    role: "concierge",
  },
  isSelf: false,
};

const ok = vi.fn(async () => ({ status: "success" as const, message: "Listo." }));
const props = {
  person,
  roleOptions: [
    { value: "concierge", label: "Conserjería" },
    { value: "admin", label: "Administración" },
  ],
  saveAction: ok,
  setActiveAction: ok,
};

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Opciones de Zoe Conserje" }));

describe("StaffCard", () => {
  it("muestra el perfil, el contacto y si ya ingresó", () => {
    render(<StaffCard {...props} />);
    const card = screen.getByRole("article", { name: "Zoe Conserje" });
    expect(card).toHaveTextContent("Conserjería");
    expect(card).toHaveTextContent("zoe@demo.invalid");
    expect(screen.getByText("Nunca ha ingresado")).toHaveAttribute("data-signed-in", "false");
  });

  it("edita sin preguntar por la vivienda y da de baja", () => {
    render(<StaffCard {...props} />);
    openMenu();
    expect(screen.getByRole("button", { name: "Dar de baja" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar datos" }));
    expect(screen.getByLabelText("Perfil en la app")).toHaveValue("concierge");
    expect(screen.queryByLabelText("Relación con la vivienda")).not.toBeInTheDocument();
  });

  it("la propia cuenta no se da de baja ni cambia su perfil", () => {
    render(
      <StaffCard
        {...props}
        person={{ ...person, isSelf: true, roleLockedReason: "No puedes cambiar tu propio perfil." }}
      />,
    );
    openMenu();
    expect(screen.queryByRole("button", { name: "Dar de baja" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar datos" }));
    expect(screen.getByLabelText("Perfil en la app")).toBeDisabled();
  });
});
