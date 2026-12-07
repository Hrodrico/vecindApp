import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FrequentVisitorCard, type FrequentVisitorItem } from "./FrequentVisitorCard";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const item: FrequentVisitorItem = {
  id: "fv-1",
  name: "Ana Pérez",
  pending: false,
  statusLabel: "Aprobada",
  details: "Familiar · RUT 12.345.678-5",
  plates: [
    { id: "p1", label: "BBCC-12", approved: true },
    { id: "p2", label: "XXYY-11", approved: false },
  ],
  reviewNote: "Bienvenida",
  awaitsReview: true,
};

const action = vi.fn(async () => ({ status: "idle" as const }));

describe("FrequentVisitorCard", () => {
  it("muestra estado, datos, patentes por aprobar y la nota de la administración", () => {
    render(<FrequentVisitorCard item={item} maxPlates={3} maxNoteLength={200} />);
    const card = screen.getByRole("article", { name: "Ana Pérez" });
    expect(within(card).getByText("Aprobada")).toBeVisible();
    expect(within(card).getByText("Familiar · RUT 12.345.678-5")).toBeVisible();
    expect(within(card).getByText("· por aprobar")).toBeVisible();
    expect(within(card).getByText("Bienvenida")).toBeVisible();
  });

  it("sin acciones es solo lectura (conserjería): sin menú ni botones para quitar", () => {
    render(<FrequentVisitorCard item={item} maxPlates={3} maxNoteLength={200} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("la vivienda agrega patentes, las quita y da de baja; con el máximo no ofrece agregar", () => {
    const { rerender } = render(
      <FrequentVisitorCard
        item={item}
        addPlateAction={action}
        removePlateAction={action}
        removeAction={action}
        maxPlates={3}
        maxNoteLength={200}
      />,
    );
    expect(screen.getByRole("button", { name: "Quitar la patente BBCC-12" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Opciones de Ana Pérez" }));
    expect(screen.getByRole("button", { name: "Agregar patente" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Dar de baja" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Aprobar|Revisar/ })).not.toBeInTheDocument();

    rerender(
      <FrequentVisitorCard
        item={item}
        addPlateAction={action}
        removeAction={action}
        maxPlates={2}
        maxNoteLength={200}
      />,
    );
    expect(screen.queryByRole("button", { name: "Agregar patente" })).not.toBeInTheDocument();
  });

  it("la administración revisa lo que espera su visto bueno", () => {
    render(
      <FrequentVisitorCard
        item={{ ...item, pending: true, statusLabel: "Por aprobar" }}
        reviewAction={action}
        maxPlates={3}
        maxNoteLength={200}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Opciones de Ana Pérez" }));
    fireEvent.click(screen.getByRole("button", { name: "Aprobar o rechazar" }));
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeVisible();
    expect(screen.getByLabelText(/Nota para la vivienda/)).toBeVisible();
  });
});
