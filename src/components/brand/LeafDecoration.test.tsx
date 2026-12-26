import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LeafDecoration } from "./LeafDecoration";

describe("LeafDecoration", () => {
  it("es solo decoración: el lector de pantalla no la lee", () => {
    const { container } = render(<LeafDecoration />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });
});
