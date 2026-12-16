import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RichText } from "./RichText";

describe("RichText", () => {
  it("muestra la negrita, la cursiva y el tachado sin las marcas", () => {
    const { container } = render(<RichText text={"*Comité* de _Administración_ ~viejo~"} />);
    expect(container.querySelector("p")).toHaveTextContent("Comité de Administración viejo");
    expect(container.querySelector("strong")).toHaveTextContent("Comité");
    expect(container.querySelector("em")).toHaveTextContent("Administración");
    expect(container.querySelector("s")).toHaveTextContent("viejo");
  });

  it("nunca interpreta HTML", () => {
    render(<RichText text={"<b>hola</b>"} />);
    expect(screen.getByText("<b>hola</b>")).toBeInTheDocument();
  });
});

describe("RichText con listas, citas y enlaces", () => {
  it("muestra viñetas, números y la cita como listas y bloque citado", () => {
    render(<RichText text={"Puntos:\n- agua\n- luz\n\n1. primero\n> Art. 5"} />);
    const lists = screen.getAllByRole("list");
    expect(lists).toHaveLength(2);
    expect(lists[0]).toHaveTextContent("agualuz");
    expect(lists[1].tagName).toBe("OL");
    expect(screen.getByText("Art. 5").closest("blockquote")).toBeInTheDocument();
  });

  it("las direcciones web abren en otra pestaña", () => {
    render(<RichText text="Formulario: https://example.com/form" />);
    const link = screen.getByRole("link", { name: "https://example.com/form" });
    expect(link).toHaveAttribute("href", "https://example.com/form");
    expect(link).toHaveAttribute("target", "_blank");
  });
});
