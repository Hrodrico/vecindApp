import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ResidenceCertificateForm } from "./ResidenceCertificateForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const props = {
  household: [
    { id: "p1", name: "Ana Demo", rut: "12345678-5" },
    { id: "p2", name: "Andrés Demo" },
  ],
  selfId: "p1",
  purposes: ["Registro Social de Hogares"],
  preview: {
    template: "Certificado para la {vivienda}:\n\n{personas}\n\n{motivo}\n\n{solicitante}",
    communityName: "Condominio Demo",
    unitLabel: "Casa 7",
    requesterName: "Ana Demo",
    locale: "es-CL",
    timeZone: "America/Santiago",
    now: "2026-05-27T15:00:00Z",
  },
  action: vi.fn(async () => ({ status: "idle" as const })),
};

describe("ResidenceCertificateForm", () => {
  it("parte con quien lo pide y la vista previa muestra lo que se enviará", () => {
    render(<ResidenceCertificateForm {...props} />);
    expect(screen.getByRole("checkbox", { name: /Ana Demo, RUT 12.345.678-5/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Andrés Demo, sin RUT registrado/ })).not.toBeChecked();
    const preview = screen.getByRole("region", { name: "Así le llegará a la administración" });
    expect(preview).toHaveTextContent("Certificado para la Casa 7:");
    expect(preview).toHaveTextContent("Ana Demo, RUT 12.345.678-5");
    expect(preview).not.toHaveTextContent("Andrés Demo");
  });

  it("puede pedirlo para otra persona de la vivienda, con el motivo", () => {
    render(<ResidenceCertificateForm {...props} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Ana Demo/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Andrés Demo/ }));
    fireEvent.change(screen.getByLabelText(/¿Para qué lo necesitas\?/), { target: { value: "Beca" } });
    const preview = screen.getByRole("region", { name: "Así le llegará a la administración" });
    expect(preview).toHaveTextContent("Andrés Demo, sin RUT registrado");
    expect(preview).toHaveTextContent("Lo necesito para: Beca.");
    expect(preview).not.toHaveTextContent("Ana Demo, RUT");
  });

  it("sin nadie marcado no deja enviar", () => {
    render(<ResidenceCertificateForm {...props} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Ana Demo/ }));
    expect(screen.getByRole("button", { name: "Enviar solicitud" })).toBeDisabled();
  });
});
