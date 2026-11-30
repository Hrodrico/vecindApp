import { render, screen } from "@testing-library/react";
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
  action: vi.fn(),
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
});
