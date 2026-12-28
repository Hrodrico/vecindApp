import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuideSheet } from "./GuideSheet";

const sections = [
  { id: "cuenta", title: "La cuenta", intro: "Es compartida.", steps: [{ text: "Escribe el correo." }] },
  {
    id: "visitas",
    title: "Registra una visita",
    steps: [{ text: "Elige la vivienda." }, { text: "Toca Registrar." }],
    options: [{ name: "Extender", text: "Suma horas." }],
    tip: "Revisa la patente.",
  },
];
const faqs = [
  { id: "a", topic: "Turno", question: "¿Cierro sesión?", answer: "No." },
  { id: "b", topic: "Visitas", question: "¿Sin cédula?", answer: "Sin identificar." },
  { id: "c", topic: "Turno", question: "¿Mi relevo?", answer: "Sigue con tu turno." },
];

describe("GuideSheet", () => {
  it("el contenido lleva a cada tarea y a las preguntas", () => {
    render(<GuideSheet sections={sections} faqs={faqs} />);
    const links = within(screen.getByRole("navigation", { name: "Contenido de la guía" })).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#cuenta", "#visitas", "#preguntas-frecuentes"]);
    for (const link of links) expect(document.querySelector(link.getAttribute("href")!)).not.toBeNull();
  });

  it("cada tarea muestra sus pasos, sus opciones y su nota", () => {
    render(<GuideSheet sections={sections} faqs={[]} />);
    const task = within(screen.getByRole("region", { name: "Registra una visita" }));
    expect(task.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "AElige la vivienda.",
      "BToca Registrar.",
    ]);
    expect(task.getByText("Extender")).toBeInTheDocument();
    expect(task.getByText("Suma horas.")).toBeInTheDocument();
    expect(task.getByText("Ten en cuenta")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Preguntas frecuentes" })).not.toBeInTheDocument();
  });

  it("agrupa las preguntas por tema, con la respuesta a la vista", () => {
    render(<GuideSheet sections={sections} faqs={faqs} />);
    const region = within(screen.getByRole("region", { name: "Preguntas frecuentes" }));
    expect(region.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Turno", "Visitas"]);
    expect(region.getByText("Sigue con tu turno.")).toBeInTheDocument();
  });
});
