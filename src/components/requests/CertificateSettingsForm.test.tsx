import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CertificateSettingsForm } from "./CertificateSettingsForm";
import { LOGO_TEXTS, SIGNATURE_TEXTS } from "@/lib/certificates";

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
const image = { pngBase64: "AAAA", width: 300, height: 100 };
const props = {
  defaultValidityDays: 20,
  minValidityDays: 1,
  maxValidityDays: 90,
  maxImageBytes: 300_000,
  logo: { image: null, texts: LOGO_TEXTS, maxWidth: 600 },
  action: vi.fn(async () => ({ status: "idle" as const })),
};

describe("CertificateSettingsForm", () => {
  it("muestra lo guardado con los RUT con puntos, la firma y un solo botón para guardar", () => {
    render(
      <CertificateSettingsForm
        {...props}
        issuer={issuer}
        ruts={{ companyRut: "76.123.456-0", representativeRut: "12.345.678-5", communityRut: "53.000.000-1" }}
        signature={{ image, texts: SIGNATURE_TEXTS, maxWidth: 900 }}
      />,
    );
    expect(screen.getByLabelText("Nombre")).toHaveValue("Administradora Demo SpA");
    expect(screen.getByLabelText("RUT de la empresa")).toHaveValue("76.123.456-0");
    expect(screen.getByLabelText("Vigencia (días)")).toHaveValue(30);
    expect(screen.getByRole("img", { name: "Firma guardada" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Guardar/ })).toHaveLength(1);
  });

  it("vacío parte con la vigencia por defecto y no guarda sin firma", () => {
    render(
      <CertificateSettingsForm
        {...props}
        issuer={null}
        ruts={null}
        signature={{ image: null, texts: SIGNATURE_TEXTS, maxWidth: 900 }}
      />,
    );
    expect(screen.getByLabelText("Vigencia (días)")).toHaveValue(20);
    fireEvent.submit(screen.getByRole("button", { name: "Guardar datos del certificado" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Falta la firma del representante legal");
    expect(props.action).not.toHaveBeenCalled();
  });
});
