import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TagFilter } from "./TagFilter";
import { UpcomingEventCard } from "./UpcomingEventCard";

const event = {
  id: "e1",
  title: "Navidad en la plaza",
  whenLabel: "sáb 20 dic, 19:00",
  location: "Plaza central",
  linkUrl: "https://forms.example.com/navidad",
};

describe("UpcomingEventCard", () => {
  it("muestra cuándo, dónde y el enlace para inscribirse fuera de la app", () => {
    render(<UpcomingEventCard event={event} />);
    expect(screen.getByRole("region", { name: "Navidad en la plaza" })).toHaveTextContent(
      "sáb 20 dic, 19:00 · Plaza central",
    );
    const link = screen.getByRole("link", { name: "Inscribirse o más información" });
    expect(link).toHaveAttribute("href", event.linkUrl);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("en el inicio se puede ocultar; en la gestión, quitar para todos", () => {
    const { rerender } = render(<UpcomingEventCard event={event} dismissAction={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Ocultar el aviso de Navidad en la plaza" })).toBeInTheDocument();
    rerender(<UpcomingEventCard event={event} deleteAction={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Quitar el aviso de Navidad en la plaza para todos" }),
    ).toBeInTheDocument();
  });
});

describe("TagFilter", () => {
  it("marca la etiqueta que se está viendo", () => {
    render(
      <TagFilter
        items={[
          { href: "/muro", label: "Todo", current: false },
          { href: "/muro?etiqueta=t1", label: "Navidad", current: true },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Navidad" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Todo" })).not.toHaveAttribute("aria-current");
  });
});
