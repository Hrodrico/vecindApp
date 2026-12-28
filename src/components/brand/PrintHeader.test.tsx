import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PrintHeader } from "./PrintHeader";

describe("PrintHeader", () => {
  it("lleva el símbolo si el condominio lo tiene, y siempre el nombre", () => {
    const { container, rerender } = render(<PrintHeader name="Los Robles" mark="/logos/robles.png" />);
    expect(screen.getByText("Los Robles")).toBeVisible();
    expect(container.querySelector("[data-brand-mark]")).not.toBeNull();
    rerender(<PrintHeader name="Los Robles" />);
    expect(container.querySelector("[data-brand-mark]")).toBeNull();
  });
});
