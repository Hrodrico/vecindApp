import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NavigationSkeleton } from "./NavigationSkeleton";

const skeleton = (container: HTMLElement) => container.querySelector("[data-nav-skeleton]")!;

describe("NavigationSkeleton", () => {
  it.each(["side", "bottom"] as const)("%s: no ofrece destinos ni lo lee el lector de pantalla", (variant) => {
    const { container } = render(<NavigationSkeleton items={8} variant={variant} />);
    expect(skeleton(container)).toHaveAttribute("aria-hidden", "true");
    expect(skeleton(container)).toHaveTextContent("");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { hidden: true })).not.toBeInTheDocument();
  });

  it("en computador, una fila por destino", () => {
    const { container } = render(<NavigationSkeleton items={8} variant="side" />);
    expect(skeleton(container).children).toHaveLength(8);
  });

  it("en celular, las pestañas que caben, sin el inicio", () => {
    const { container, rerender } = render(<NavigationSkeleton items={8} variant="bottom" />);
    expect(skeleton(container).firstElementChild!.children).toHaveLength(5);
    rerender(<NavigationSkeleton items={4} variant="bottom" />);
    expect(skeleton(container).firstElementChild!.children).toHaveLength(3);
  });
});
