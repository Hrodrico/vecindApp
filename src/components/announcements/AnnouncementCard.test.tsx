import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnnouncementCard, type AnnouncementItem } from "./AnnouncementCard";

const item: AnnouncementItem = {
  id: "a1",
  href: "/avisos/a1",
  kind: "service",
  kindLabel: "Cortes y seguridad",
  title: "Corte de agua",
  whenLabel: "Hoy, hasta las 18:00",
  metaLabel: "Conserjería · Hoy, 09:00",
  isNew: true,
};

describe("AnnouncementCard", () => {
  it("enlaza al aviso con su título y muestra cuándo y quién", () => {
    render(<AnnouncementCard item={item} />);
    expect(screen.getByRole("link", { name: "Corte de agua" })).toHaveAttribute("href", "/avisos/a1");
    expect(screen.getByText("Hoy, hasta las 18:00")).toBeInTheDocument();
    expect(screen.getByText("Conserjería · Hoy, 09:00")).toBeInTheDocument();
    expect(screen.getByText("Nuevo")).toBeInTheDocument();
  });

  it("uno cerrado lo dice, y quien publica ve cuántos lo leyeron", () => {
    render(
      <AnnouncementCard
        item={{ ...item, isNew: false, closedLabel: "Ya terminó", readLabel: "Lo leyeron 3 de 50 viviendas" }}
      />,
    );
    expect(screen.queryByText("Nuevo")).not.toBeInTheDocument();
    expect(screen.getByText("Ya terminó")).toBeInTheDocument();
    expect(screen.getByText("Lo leyeron 3 de 50 viviendas")).toBeInTheDocument();
  });
});
