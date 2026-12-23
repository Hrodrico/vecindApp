import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { normalizeSearch } from "@/lib/search";
import { GuideFaqList, type GuideFaqItem } from "./GuideFaqList";

const faq = (
  id: string,
  topic: string,
  question: string,
  answer: string,
  href?: string,
  featured = true,
): GuideFaqItem => ({
  id,
  topic,
  question,
  answer,
  href,
  linkText: href && "Ir",
  searchText: normalizeSearch(`${topic} ${question} ${answer}`),
  featured,
});

const items = [
  faq("codigo", "Ingreso", "No me llega el código", "Revisa el spam."),
  faq("reserva", "Reservas", "¿Cómo cancelo una reserva?", "Toca Cancelar.", "/estacionamientos"),
  faq("piscina", "Comunidad", "¿Hay piscina?", "No.", undefined, false),
];

describe("GuideFaqList", () => {
  it("de entrada muestra solo las más consultadas y el resto con un botón, agrupadas por tema", () => {
    render(<GuideFaqList items={items} />);
    expect(screen.getByRole("heading", { name: "Preguntas frecuentes" })).toBeInTheDocument();
    expect(screen.queryByText("¿Hay piscina?")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Ingreso" })).not.toBeInTheDocument();
    const all = screen.getByRole("button", { name: "Ver todas las preguntas (3)" });
    expect(all).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(all);
    expect(screen.getByText("¿Hay piscina?")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ingreso" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver menos preguntas" })).toHaveAttribute("aria-expanded", "true");
  });

  it("las respuestas parten cerradas", () => {
    render(<GuideFaqList items={items} />);
    const question = screen.getByText("No me llega el código");
    expect(question.closest("details")).not.toHaveAttribute("open");
    expect(screen.getByRole("link", { name: "Ir" })).toHaveAttribute("href", "/estacionamientos");
  });

  it("busca en todas, también las que no se ven de entrada", () => {
    render(<GuideFaqList items={items} />);
    fireEvent.change(screen.getByLabelText("Buscar en las preguntas frecuentes"), { target: { value: "piscina" } });
    expect(screen.getByText("¿Hay piscina?").closest("details")).toHaveAttribute("open");
  });

  it("busca sin tildes y abre las que coinciden", () => {
    render(<GuideFaqList items={items} />);
    fireEvent.change(screen.getByLabelText("Buscar en las preguntas frecuentes"), { target: { value: "codigo" } });
    expect(screen.getByText("No me llega el código").closest("details")).toHaveAttribute("open");
    expect(screen.queryByText("¿Cómo cancelo una reserva?")).not.toBeInTheDocument();
  });

  it("dice cuando nada coincide", () => {
    render(<GuideFaqList items={items} />);
    fireEvent.change(screen.getByLabelText("Buscar en las preguntas frecuentes"), { target: { value: "gimnasio" } });
    expect(screen.getByText("Ninguna pregunta coincide")).toBeInTheDocument();
  });
});
