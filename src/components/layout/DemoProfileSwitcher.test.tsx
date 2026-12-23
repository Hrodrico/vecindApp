import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DemoProfileSwitcher } from "./DemoProfileSwitcher";

const props = {
  units: [
    { value: "a", label: "Casa A" },
    { value: "b", label: "Casa B" },
  ],
  roles: [
    { value: "resident", label: "Vecino" },
    { value: "committee", label: "Comité" },
  ],
  currentUnitId: "b",
  currentRole: "committee",
  rolesWithoutUnit: ["concierge"],
  action: vi.fn(),
  profileHref: "/perfil",
  helpHref: "/ayuda",
};

describe("DemoProfileSwitcher", () => {
  it("resume la vivienda y el perfil actuales", () => {
    render(<DemoProfileSwitcher {...props} />);
    expect(screen.getByText("Casa B", { selector: "summary span" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Modo demo: Casa B, Comité/)).toBeInTheDocument();
  });

  it("parte con la vivienda y el perfil actuales seleccionados", () => {
    render(<DemoProfileSwitcher {...props} />);
    expect(screen.getByLabelText("Vivienda")).toHaveValue("b");
    expect(screen.getByLabelText("Perfil")).toHaveValue("committee");
  });

  it("deshabilita la vivienda al elegir un perfil sin vivienda", async () => {
    const user = userEvent.setup();
    render(<DemoProfileSwitcher {...props} roles={[...props.roles, { value: "concierge", label: "Conserjería" }]} />);
    await user.selectOptions(screen.getByLabelText("Perfil"), "concierge");
    expect(screen.getByLabelText("Vivienda")).toBeDisabled();
  });

  it("muestra el perfil en el resumen cuando no hay vivienda", () => {
    render(<DemoProfileSwitcher {...props} currentUnitId={undefined} currentRole="committee" />);
    expect(screen.getByText("Comité", { selector: "summary span" })).toBeInTheDocument();
  });
});
