import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NoticeList, type NoticeItem } from "./NoticeList";

const items: NoticeItem[] = [
  { id: "a", title: "Solo visitas", message: "No residentes.", icon: <svg data-testid="icono" /> },
  { id: "b", title: "Multa", message: "1 UF." },
];

describe("NoticeList", () => {
  it("expone los avisos como región nombrada por su título", () => {
    render(<NoticeList title="Antes de reservar" items={items} />);
    const region = screen.getByRole("complementary", { name: "Antes de reservar" });
    expect(within(region).getAllByRole("listitem")).toHaveLength(2);
    expect(region).toHaveTextContent("Multa1 UF.");
  });

  it("oculta los íconos a los lectores de pantalla", () => {
    render(<NoticeList title="Avisos" items={items} />);
    expect(screen.getByTestId("icono").parentElement).toHaveAttribute("aria-hidden");
  });

  it("no muestra nada sin avisos", () => {
    const { container } = render(<NoticeList title="Avisos" items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
