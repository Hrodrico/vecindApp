import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CertificateSignatureForm } from "./CertificateSignatureForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const props = {
  maxWidth: 900,
  maxBytes: 300_000,
  saveAction: vi.fn(async () => ({ status: "idle" as const })),
  removeAction: vi.fn(async () => ({ status: "idle" as const })),
};

describe("CertificateSignatureForm", () => {
  it("sin firma ofrece elegir una; guardar aparece solo con una imagen elegida", () => {
    render(<CertificateSignatureForm {...props} signature={null} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Elegir imagen de la firma")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar firma" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quitar firma" })).not.toBeInTheDocument();
  });

  it("con firma la muestra y pide confirmar antes de quitarla", () => {
    render(<CertificateSignatureForm {...props} signature={{ pngBase64: "AAAA", width: 300, height: 100 }} />);
    expect(screen.getByRole("img", { name: "Firma guardada" })).toBeInTheDocument();
    expect(screen.getByLabelText("Cambiar la firma")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitar firma" }));
    expect(screen.getByText("¿Quitar la firma?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mantener firma" }));
    expect(screen.queryByText("¿Quitar la firma?")).not.toBeInTheDocument();
  });

  it("al quitar la firma se cierra la confirmación", () => {
    const { rerender } = render(
      <CertificateSignatureForm {...props} signature={{ pngBase64: "AAAA", width: 300, height: 100 }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Quitar firma" }));
    expect(screen.getByText("¿Quitar la firma?")).toBeInTheDocument();
    rerender(<CertificateSignatureForm {...props} signature={null} />);
    expect(screen.queryByText("¿Quitar la firma?")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Elegir imagen de la firma")).toBeInTheDocument();
  });
});
