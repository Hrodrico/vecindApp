import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnitCertificateList } from "./UnitCertificateList";

const item = {
  id: "c1",
  folio: 7,
  names: ["Ana Demo", "Beto Demo"],
  purpose: "Beca",
  issuedLabel: "21/12/2026",
  expiresLabel: "10/01/2027",
};

describe("UnitCertificateList", () => {
  afterEach(() => vi.restoreAllMocks());

  it("muestra folio, personas, motivo y vigencia, con un Descargar por certificado", () => {
    render(<UnitCertificateList items={[item, { ...item, id: "c2", folio: 6, purpose: null }]} action={vi.fn()} />);
    expect(screen.getByText("Folio 7")).toBeInTheDocument();
    expect(screen.getAllByText("Ana Demo, Beto Demo")).toHaveLength(2);
    expect(screen.getByText("Beca")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Descargar el folio 6" })).toBeInTheDocument();
  });

  it("pide el mismo certificado por su id y guarda el PDF", async () => {
    const action = vi.fn(async (data: FormData) => {
      expect(data.get("certificateId")).toBe("c1");
      return {
        status: "success" as const,
        message: "Certificado folio 7 descargado",
        fileName: "f7.pdf",
        base64: "JVBERi0=",
      };
    });
    const createObjectURL = vi.fn(() => "blob:pdf");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<UnitCertificateList items={[item]} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Descargar el folio 7" }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(action).toHaveBeenCalledOnce();
  });
});
