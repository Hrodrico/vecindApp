import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pagination } from "./Pagination";

describe("Pagination", () => {
  const hrefFor = (n: number) => `/muro?pagina=${n}`;

  it("no se muestra con una sola página", () => {
    const { container } = render(<Pagination page={1} pageCount={1} hrefFor={hrefFor} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("marca la página actual y enlaza a la anterior y la siguiente", () => {
    render(<Pagination page={2} pageCount={3} hrefFor={hrefFor} />);
    expect(screen.getByRole("link", { name: "Página 2" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Página anterior" })).toHaveAttribute("href", "/muro?pagina=1");
    expect(screen.getByRole("link", { name: "Página siguiente" })).toHaveAttribute("href", "/muro?pagina=3");
  });

  it("en la última página no ofrece la siguiente", () => {
    render(<Pagination page={3} pageCount={3} hrefFor={hrefFor} />);
    expect(screen.queryByRole("link", { name: "Página siguiente" })).not.toBeInTheDocument();
  });
});
