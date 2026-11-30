import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LinkList } from "./LinkList";

describe("LinkList", () => {
  it("abre cada enlace en otra pestaña de forma segura y lo anuncia", () => {
    render(<LinkList links={[{ id: "r", label: "Reglamento", url: "https://example.com/r" }]} />);
    const link = screen.getByRole("link", { name: /Reglamento.*se abre en otra pestaña/ });
    expect(link).toHaveAttribute("href", "https://example.com/r");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});
