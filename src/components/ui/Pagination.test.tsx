import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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

  it("con onSelect, son botones que cambian la página sin enlaces", async () => {
    const onSelect = vi.fn();
    render(<Pagination page={1} pageCount={3} onSelect={onSelect} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    await userEvent.click(screen.getByRole("button", { name: "Página 3" }));
    expect(onSelect.mock.calls).toEqual([[2], [3]]);
  });
});
