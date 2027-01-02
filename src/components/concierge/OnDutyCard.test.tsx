import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OnDutyCard, type OnDutyItem } from "./OnDutyCard";

const jorge: OnDutyItem = {
  id: "c1",
  name: "Jorge",
  roleLabel: "Conserje de reemplazo",
  photoSrc: "/conserjes/fotos/c1?v=1",
  onDuty: true,
  detail: "De turno hasta las 08:00",
};
const ana: OnDutyItem = {
  id: "c2",
  name: "Ana",
  roleLabel: "Conserje",
  onDuty: false,
  detail: "Ya terminó su turno de hoy",
};

describe("OnDutyCard", () => {
  it("muestra quién atiende con su foto y quién vino antes con su inicial", () => {
    render(<OnDutyCard items={[jorge, ana]} />);
    const [first, second] = within(screen.getByRole("region", { name: "En la caseta" })).getAllByRole("listitem");
    expect(first).toHaveTextContent("JorgeConserje de reemplazoDe turno hasta las 08:00");
    expect(first.querySelector("img")).toHaveAttribute("src", "/conserjes/fotos/c1?v=1");
    expect(second).toHaveTextContent("Ya terminó su turno de hoy");
    expect(second.querySelector("img")).toBeNull();
    expect(screen.queryByText(/Nadie se ha identificado/)).not.toBeInTheDocument();
  });

  it("sin nadie de turno lo dice, aunque alguien haya venido antes", () => {
    const { rerender } = render(<OnDutyCard items={[]} />);
    expect(screen.getByText("Nadie se ha identificado en este turno.")).toBeInTheDocument();
    rerender(<OnDutyCard items={[ana]} />);
    expect(screen.getByText("Nadie se ha identificado en este turno.")).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
  });
});
