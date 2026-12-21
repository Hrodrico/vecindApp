import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BrandMark } from "./BrandMark";

describe("BrandMark", () => {
  // * jsdom no implementa mask-image: la máscara se revisa en las capturas.
  it("es decorativo: queda oculto para el lector de pantalla", () => {
    const { container } = render(<BrandMark src="/logos/simbolo.png" className="h-8 w-8 bg-primary" />);
    const mark = container.querySelector("[data-brand-mark]");
    expect(mark).toHaveAttribute("aria-hidden", "true");
  });
});
