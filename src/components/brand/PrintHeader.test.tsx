import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PrintHeader } from "./PrintHeader";

describe("PrintHeader", () => {
  it("dice de quién es la hoja, su título, para qué sirve y la edición", () => {
    const { container } = render(
      <PrintHeader
        name="Condominio Demo"
        mark="/logos/demo-mark.png"
        title="Guía de la caseta"
        subtitle="Paso a paso"
        edition="Edición 2027"
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Guía de la caseta" })).toBeInTheDocument();
    expect(screen.getByText("Condominio Demo · Edición 2027")).toBeInTheDocument();
    expect(screen.getByText("Paso a paso")).toBeInTheDocument();
    expect(container.querySelector('[style*="demo-mark"]')).not.toBeNull();
  });

  it("sin símbolo ni edición, va solo el texto", () => {
    const { container } = render(<PrintHeader name="Condominio Demo" title="Guía" />);
    expect(screen.getByText("Condominio Demo")).toBeInTheDocument();
    expect(container.querySelector("[style]")).toBeNull();
  });
});
