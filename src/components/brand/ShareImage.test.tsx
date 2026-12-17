import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ShareImage } from "./ShareImage";

describe("ShareImage", () => {
  const props = {
    name: "Condominio de prueba",
    tagline: "La comunidad de prueba",
    initials: "CP",
    background: "#000000",
    foreground: "#ffffff",
    height: 630,
  };

  it("muestra el nombre, la frase y las iniciales sin símbolo", () => {
    render(<ShareImage {...props} />);
    expect(screen.getByText("Condominio de prueba")).toBeInTheDocument();
    expect(screen.getByText("La comunidad de prueba")).toBeInTheDocument();
    expect(screen.getByText("CP")).toBeInTheDocument();
  });

  it("muestra el símbolo en vez de las iniciales", () => {
    const { container } = render(<ShareImage {...props} markSrc="data:image/png;base64,AAAA" />);
    expect(container.querySelector("img")).toHaveAttribute("src", "data:image/png;base64,AAAA");
    expect(screen.queryByText("CP")).not.toBeInTheDocument();
  });
});
