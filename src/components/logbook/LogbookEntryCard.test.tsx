import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LogbookEntryCard, type LogbookItem } from "./LogbookEntryCard";

const item: LogbookItem = {
  id: "l1",
  href: "/libro/l1",
  kind: "complaint",
  kindLabel: "Reclamo",
  timeLabel: "23:10",
  activity: "Ruidos molestos",
  notes: "Música fuerte.",
  unitLabel: "Casa 14",
  authorLabel: "Ana Soto",
  statusLabel: "Abierto",
  open: true,
  answered: false,
  edited: true,
  photoCount: 2,
};

describe("LogbookEntryCard", () => {
  it("enlaza al registro con su actividad y muestra hora, estado, quién y la vivienda", () => {
    render(<LogbookEntryCard item={item} />);
    expect(screen.getByRole("link", { name: "Ruidos molestos" })).toHaveAttribute("href", "/libro/l1");
    expect(screen.getByText("23:10")).toBeInTheDocument();
    expect(screen.getByText("Reclamo · Abierto")).toBeInTheDocument();
    expect(screen.getByText("Corregido")).toBeInTheDocument();
    expect(screen.getByText("Ana Soto · Casa 14")).toBeInTheDocument();
    expect(screen.getByText("2 fotos")).toBeInTheDocument();
  });

  it("una novedad, sin estado ni fotos; con el día si es de otro", () => {
    render(
      <LogbookEntryCard
        item={{
          ...item,
          kind: "novelty",
          kindLabel: "Novedad",
          statusLabel: undefined,
          photoCount: 0,
          dayLabel: "14 dic",
        }}
      />,
    );
    expect(screen.getByText("Novedad")).toBeInTheDocument();
    expect(screen.getByText("14 dic")).toBeInTheDocument();
    expect(screen.queryByText(/fotos?$/)).toBeNull();
  });
});
