import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConciergeCard, type ConciergeItem } from "./ConciergeCard";

const item = (over: Partial<ConciergeItem>): ConciergeItem => ({
  id: "c1",
  name: "Ana Soto",
  rutLabel: "11.111.111-1",
  fields: { rut: "11.111.111-1", firstName: "Ana", lastName: "Soto" },
  status: "approved",
  statusLabel: "Aprobado",
  kind: "regular",
  kindLabel: "Titular",
  pinLabel: "Tiene PIN",
  hasPin: true,
  hasPasskey: false,
  ...over,
});

const actions = {
  saveAction: vi.fn(),
  reviewAction: vi.fn(),
  setActiveAction: vi.fn(),
  resetPinAction: vi.fn(),
  removePasskeyAction: vi.fn(),
  uploadPhotoAction: vi.fn(),
  removePhotoAction: vi.fn(),
  photoRules: {
    maxPhotoDimension: 640,
    maxPhotoBytes: 90_000,
    photoQuality: 0.75,
    thumbDimension: 160,
    thumbMaxBytes: 20_000,
  },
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

  it("dice si tiene huella y la gestión la puede quitar desde su menú", async () => {
    render(<ConciergeCard concierge={item({ hasPasskey: true, passkeyLabel: "Con huella" })} {...actions} />);
    expect(screen.getByRole("article", { name: "Ana Soto" })).toHaveTextContent("Con huella");
    await userEvent.click(screen.getByRole("button", { name: "Opciones de Ana Soto" }));
    expect(screen.getByRole("button", { name: "Quitar huella" })).toBeInTheDocument();
  });

  it("dice si es titular o reemplazo y su foto se agrega, se cambia o se quita desde el menú", async () => {
    const { rerender } = render(<ConciergeCard concierge={item({})} {...actions} />);
    expect(screen.getByRole("article", { name: "Ana Soto" })).toHaveTextContent("Titular");
    await userEvent.click(screen.getByRole("button", { name: "Opciones de Ana Soto" }));
    await userEvent.click(screen.getByRole("button", { name: "Agregar foto" }));
    expect(screen.queryByRole("button", { name: "Quitar foto" })).not.toBeInTheDocument();
    rerender(<ConciergeCard concierge={item({ photoSrc: "/conserjes/fotos/c1?v=1" })} {...actions} />);
    expect(screen.getByRole("button", { name: "Quitar foto" })).toBeInTheDocument();
  });

  it("lleva a sus turnos y descarga su ficha, solo si el perfil puede", async () => {
    const links = [
      { id: "shifts", label: "Ver turnos", href: "/turnos?conserje=c1" },
      { id: "card", label: "Ficha para vecinos (PDF)", href: "/conserjes/ficha/c1", download: true },
    ];
    const { rerender } = render(<ConciergeCard concierge={item({ links })} {...actions} />);
    await userEvent.click(screen.getByRole("button", { name: "Opciones de Ana Soto" }));
    expect(screen.getByRole("link", { name: "Ver turnos" })).toHaveAttribute("href", "/turnos?conserje=c1");
    expect(screen.getByRole("link", { name: "Ficha para vecinos (PDF)" })).toHaveAttribute("download");
    rerender(<ConciergeCard concierge={item({})} {...actions} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("sin huella no ofrece quitarla", async () => {
    render(<ConciergeCard concierge={item({})} {...actions} />);
    await userEvent.click(screen.getByRole("button", { name: "Opciones de Ana Soto" }));
    expect(screen.queryByRole("button", { name: "Quitar huella" })).not.toBeInTheDocument();
  });
});
