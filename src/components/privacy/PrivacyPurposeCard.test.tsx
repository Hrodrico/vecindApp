import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PrivacyPurposeCard } from "./PrivacyPurposeCard";

describe("PrivacyPurposeCard", () => {
  it("muestra los datos, para qué, quién y cuánto tiempo", () => {
    render(
      <PrivacyPurposeCard
        title="Visitas"
        data={["Nombre", "Patente"]}
        purpose="Controlar quién entra."
        who="La conserjería."
        durations={["Registro de ingresos: 12 meses.", "Frecuentes: mientras sigan."]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Visitas" })).toBeInTheDocument();
    const data = screen.getByRole("list", { name: "Datos de Visitas" });
    expect(
      within(data)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Nombre", "Patente"]);
    expect(screen.getByText("Controlar quién entra.")).toBeInTheDocument();
    expect(screen.getByText("La conserjería.")).toBeInTheDocument();
    expect(screen.getByText("Registro de ingresos: 12 meses.")).toBeInTheDocument();
    expect(screen.getByText("Frecuentes: mientras sigan.")).toBeInTheDocument();
  });
});
