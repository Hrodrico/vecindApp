import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuideSectionCard } from "./GuideSectionCard";

describe("GuideSectionCard", () => {
  it("muestra los pasos numerados, la nota y el botón a la pantalla", () => {
    render(
      <GuideSectionCard
        id="reservar"
        title="Reserva un estacionamiento"
        intro="Para tus visitas."
        steps={[{ text: "Elige el día." }, { text: "Toca Reservar." }]}
        tip="Solo aparecen los horarios libres."
        href="/estacionamientos"
        hrefLabel="Ir a Estacionamientos"
      />,
    );
    const section = screen.getByRole("region", { name: "Reserva un estacionamiento" });
    expect(section).toHaveAttribute("id", "reservar");
    expect(
      within(section)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["1Elige el día.", "2Toca Reservar."]);
    expect(within(section).getByText("Solo aparecen los horarios libres.")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "Ir a Estacionamientos" })).toHaveAttribute(
      "href",
      "/estacionamientos",
    );
  });

  it("explica cada opción", () => {
    render(
      <GuideSectionCard
        id="reservar"
        title="Reserva"
        steps={[{ text: "Elige el día." }]}
        options={[{ name: "Liberar", text: "Termina la reserva en curso." }]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Qué significa cada opción" })).toBeInTheDocument();
    expect(screen.getByRole("term")).toHaveTextContent("Liberar");
    expect(screen.getByRole("definition")).toHaveTextContent("Termina la reserva en curso.");
  });

  it("sin pantalla, no hay botón", () => {
    render(<GuideSectionCard id="instalar" title="Instala la app" steps={[{ text: "Abre el enlace." }]} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
