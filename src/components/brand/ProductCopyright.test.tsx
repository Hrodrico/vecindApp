import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductCopyright } from "./ProductCopyright";

describe("ProductCopyright", () => {
  it("muestra el año y el nombre del producto en el pie", () => {
    render(<ProductCopyright name="Producto" year={2027} />);
    expect(screen.getByRole("contentinfo")).toHaveTextContent("© 2027 Producto");
  });
});
