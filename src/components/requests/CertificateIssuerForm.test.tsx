import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CertificateIssuerForm } from "./CertificateIssuerForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const issuer = {
  communityRut: "53000000-1",
  address: "Calle Falsa 123",
  commune: "Comuna Demo",
  companyName: "Administradora Demo SpA",
  companyRut: "76123456-0",
  representativeName: "Rosa Demo",
  representativeRut: "12345678-5",
  validityDays: 30,
};
const props = { defaultValidityDays: 20, minValidityDays: 1, maxValidityDays: 90, action: vi.fn() };

describe("CertificateIssuerForm", () => {
  it("muestra lo guardado con los RUT con puntos", () => {
    render(
      <CertificateIssuerForm
        {...props}
        issuer={issuer}
        ruts={{ companyRut: "76.123.456-0", representativeRut: "12.345.678-5", communityRut: "53.000.000-1" }}
      />,
    );
    expect(screen.getByLabelText("Nombre")).toHaveValue("Administradora Demo SpA");
    expect(screen.getByLabelText("RUT de la empresa")).toHaveValue("76.123.456-0");
    expect(screen.getByLabelText("Vigencia (días)")).toHaveValue(30);
  });

  it("vacío parte con la vigencia por defecto", () => {
    render(<CertificateIssuerForm {...props} issuer={null} ruts={null} />);
    expect(screen.getByLabelText("Nombre")).toHaveValue("");
    expect(screen.getByLabelText("Vigencia (días)")).toHaveValue(20);
  });
});
