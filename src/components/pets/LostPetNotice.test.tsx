import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LostPetNotice, type LostPetItem } from "./LostPetNotice";

const pet: LostPetItem = {
  id: "m9",
  href: "/mascotas/m9",
  name: "Canela",
  summary: "Perro · Hembra",
  unitLabel: "Casa 9",
  since: "Hoy, 09:15",
  note: "Se escapó por el portón.",
};

describe("LostPetNotice", () => {
  it("enlaza a la ficha y pide avisar a la conserjería sin contacto", () => {
    render(<LostPetNotice pet={pet} />);
    expect(screen.getByRole("link", { name: "Se perdió Canela" })).toHaveAttribute("href", "/mascotas/m9");
    expect(screen.getByText("Si la ves, avisa a la conserjería.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ocultar/ })).not.toBeInTheDocument();
  });

  it("con contacto, ofrece llamar y escribir por WhatsApp", () => {
    render(<LostPetNotice pet={{ ...pet, contact: { name: "Ana Soto", phone: "912345678" } }} />);
    expect(screen.getByText("Si la ves, avisa a Ana Soto o a la conserjería.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Llamar/ })).toHaveAttribute("href", expect.stringContaining("tel:"));
    expect(screen.getByRole("link", { name: /WhatsApp/ })).toBeInTheDocument();
  });

  it("se puede ocultar con la X", () => {
    render(<LostPetNotice pet={pet} dismissAction={async () => {}} />);
    expect(screen.getByRole("button", { name: "Ocultar el aviso de Canela" })).toBeInTheDocument();
  });
});
