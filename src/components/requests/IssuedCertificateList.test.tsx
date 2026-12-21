import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IssuedCertificateList } from "./IssuedCertificateList";

const item = {
  id: "c1",
  folio: 7,
  unitLabel: "Casa 4",
  people: ["Ana Demo, RUT 12.345.678-5"],
  purpose: "Beca",
  requestedBy: "Ana Demo",
  issuedLabel: "21/12/2026",
  expiresLabel: "10/01/2027",
  valid: true,
};

describe("IssuedCertificateList", () => {
  it("muestra folio, vivienda, personas, motivo y quién lo descargó", () => {
    render(<IssuedCertificateList items={[item, { ...item, id: "c2", folio: 6, valid: false, purpose: null }]} />);
    expect(screen.getByText("Folio 7 · Casa 4")).toBeInTheDocument();
    expect(screen.getAllByText("Ana Demo, RUT 12.345.678-5")).toHaveLength(2);
    expect(screen.getByText("Beca")).toBeInTheDocument();
    expect(screen.getAllByText("21/12/2026 por Ana Demo")).toHaveLength(2);
    expect(screen.getByText("Vigente")).toBeInTheDocument();
    expect(screen.getByText("Vencido")).toBeInTheDocument();
  });

  it("sin certificados lo dice", () => {
    render(<IssuedCertificateList items={[]} />);
    expect(screen.getByText("Aún no se emite ninguno")).toBeInTheDocument();
  });
});
