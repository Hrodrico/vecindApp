import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConciergeCard, type ConciergeItem } from "./ConciergeCard";

const item = (over: Partial<ConciergeItem>): ConciergeItem => ({
  id: "c1",
  name: "Ana Soto",
  rutLabel: "11.111.111-1",
  fields: { rut: "11.111.111-1", firstName: "Ana", lastName: "Soto" },
  status: "approved",
  statusLabel: "Aprobado",
  pinLabel: "Tiene PIN",
  hasPin: true,
  ...over,
});

const actions = {
  saveAction: vi.fn(),
  reviewAction: vi.fn(),
  setActiveAction: vi.fn(),
  resetPinAction: vi.fn(),
};

describe("ConciergeCard", () => {
  it("muestra su estado, RUT y PIN, sin botones de revisión si ya está aprobado", () => {
    render(<ConciergeCard concierge={item({})} {...actions} />);
    const card = screen.getByRole("article", { name: "Ana Soto" });
    expect(card).toHaveTextContent("Aprobado");
    expect(card).toHaveTextContent("RUT 11.111.111-1");
    expect(card).toHaveTextContent("Tiene PIN");
    expect(screen.queryByRole("button", { name: "Aprobar a Ana Soto" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Opciones de Ana Soto" })).toBeInTheDocument();
  });

  it("un reemplazo pendiente se aprueba o rechaza desde la tarjeta", () => {
    render(
      <ConciergeCard concierge={item({ status: "pending", statusLabel: "Pendiente", hasPin: true })} {...actions} />,
    );
    expect(screen.getByRole("button", { name: "Aprobar a Ana Soto" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rechazar a Ana Soto" })).toBeInTheDocument();
  });
});
