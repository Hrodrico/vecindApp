import { fireEvent, render, screen } from "@testing-library/react";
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
  searchText: "casa 4 ana demo beca",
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

  it("busca por vivienda (número exacto), nombre o motivo", () => {
    render(
      <IssuedCertificateList
        items={[
          item,
          {
            ...item,
            id: "c2",
            folio: 8,
            unitLabel: "Casa 14",
            searchText: "casa 14 beto demo registro social de hogares",
          },
          { ...item, id: "c3", folio: 9, unitLabel: "Casa 40", searchText: "casa 40 ana demo beca" },
        ]}
      />,
    );
    const search = screen.getByLabelText("Buscar por vivienda, nombre o motivo");
    fireEvent.change(search, { target: { value: "4" } });
    expect(screen.getByText("Folio 7 · Casa 4")).toBeInTheDocument();
    expect(screen.queryByText("Folio 8 · Casa 14")).not.toBeInTheDocument();
    expect(screen.queryByText("Folio 9 · Casa 40")).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: "registro social" } });
    expect(screen.getByText("Folio 8 · Casa 14")).toBeInTheDocument();
    expect(screen.queryByText("Folio 7 · Casa 4")).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: "beto" } });
    expect(screen.getByText("Folio 8 · Casa 14")).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "7" } });
    expect(screen.getByText("Ningún certificado calza con la búsqueda")).toBeInTheDocument();
  });

  it("muestra de a 20 y el buscador vuelve a la primera página", () => {
    const many = Array.from({ length: 45 }, (_, i) => ({
      ...item,
      id: `c${i}`,
      folio: 45 - i,
      unitLabel: `Casa ${i + 1}`,
      searchText: `casa ${i + 1} ana demo beca`,
    }));
    render(<IssuedCertificateList items={many} />);
    const list = () => screen.getByRole("list", { name: "Certificados emitidos" });
    expect(list().querySelectorAll(":scope > li")).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: "Página 3" }));
    expect(list().querySelectorAll(":scope > li")).toHaveLength(5);
    expect(screen.getByText("Folio 5 · Casa 41")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Buscar por vivienda/), { target: { value: "beca" } });
    expect(screen.getByRole("button", { name: "Página 1" })).toHaveAttribute("aria-current", "page");
  });

  it("sin certificados lo dice", () => {
    render(<IssuedCertificateList items={[]} />);
    expect(screen.getByText("Aún no se emite ninguno")).toBeInTheDocument();
  });
});
