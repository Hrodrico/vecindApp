import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkRulesNotice } from "./WorkRulesNotice";

const rules = { title: "Antes de la obra", message: "Envía los datos técnicos.", points: ["Sin ruido los domingos."] };

describe("WorkRulesNotice", () => {
  it("muestra las normas y el correo con el asunto escrito", () => {
    render(<WorkRulesNotice rules={rules} email="adm@example.com" subject="Obra en Casa 1" />);
    expect(screen.getByText("Envía los datos técnicos.")).toBeVisible();
    expect(screen.getByRole("listitem")).toHaveTextContent("Sin ruido los domingos.");
    expect(screen.getByRole("link", { name: "adm@example.com" })).toHaveAttribute(
      "href",
      "mailto:adm@example.com?subject=Obra%20en%20Casa%201",
    );
  });

  it("con el permiso registrado, deja solo las normas", () => {
    render(<WorkRulesNotice rules={rules} email="adm@example.com" subject="Obra en Casa 1" registered />);
    expect(screen.getByRole("listitem")).toBeVisible();
    expect(screen.queryByText("Envía los datos técnicos.")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("sin correo en el directorio, no muestra el enlace", () => {
    render(<WorkRulesNotice rules={rules} email={null} subject="Obra en Casa 1" />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
