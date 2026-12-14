import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WorkPermitCard, type WorkPermitItem } from "./WorkPermitCard";

const item: WorkPermitItem = {
  id: "p1",
  title: "Casa 12 · Estacionamiento 3",
  daysLabel: "Hoy – dom 27 dic",
  scheduleLabel: "Día y noche",
  plateLabel: "BBCC-12",
  description: "Cambio de piso",
  started: true,
  extendDays: [{ value: "2026-12-28", label: "lun 28 dic" }],
};
const limits = { pauseDays: 30, maxReasonLength: 300 };
const action = vi.fn(async () => ({ status: "idle" as const }));

describe("WorkPermitCard", () => {
  it("sin acciones es solo lectura (la caseta)", () => {
    render(<WorkPermitCard item={item} {...limits} />);
    expect(screen.getByRole("article", { name: item.title })).toHaveTextContent("BBCC-12 · Cambio de piso");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("al terminarlo advierte la pausa, salvo que aún no empiece", async () => {
    const { rerender } = render(<WorkPermitCard item={item} endAction={action} {...limits} />);
    await userEvent.click(screen.getByRole("button", { name: /Opciones/ }));
    await userEvent.click(screen.getByRole("button", { name: "Terminar permiso" }));
    expect(screen.getByText(/próximos 30 días/)).toBeVisible();
    rerender(<WorkPermitCard item={{ ...item, started: false }} endAction={action} {...limits} />);
    expect(screen.queryByText(/próximos 30 días/)).not.toBeInTheDocument();
  });

  it("la administración lo extiende o lo anula con un motivo obligatorio", async () => {
    render(<WorkPermitCard item={item} extendAction={action} cancelAction={action} {...limits} />);
    await userEvent.click(screen.getByRole("button", { name: /Opciones/ }));
    await userEvent.click(screen.getByRole("button", { name: "Anular permiso" }));
    expect(screen.getByLabelText("Motivo")).toBeRequired();
  });
});
