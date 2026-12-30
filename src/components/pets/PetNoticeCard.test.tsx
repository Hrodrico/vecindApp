import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/components/ui/action-result";
import { PetNoticeCard, type PetNoticeItem } from "./PetNoticeCard";

const action = vi.fn(async (): Promise<ActionResult> => ({ status: "success", message: "" }));
const notice: PetNoticeItem = {
  id: "a1",
  href: "/mascotas/m1",
  title: "Vieron a Rocco fuera de casa",
  body: "En la plaza.",
  since: "Hoy, 09:15",
};

describe("PetNoticeCard", () => {
  it("la casa ve sus respuestas y no los datos del personal", () => {
    render(
      <PetNoticeCard
        notice={{ ...notice, answers: [{ value: "on-way", label: "Voy en camino" }] }}
        answerAction={action}
        closeAction={action}
      />,
    );
    expect(screen.getByRole("link", { name: notice.title })).toHaveAttribute("href", "/mascotas/m1");
    expect(screen.getByRole("button", { name: "Voy en camino" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Llamar/ })).not.toBeInTheDocument();
  });

  it("el personal ve a quién llamar, el recordatorio y cómo cerrarlo", () => {
    render(
      <PetNoticeCard
        notice={{
          ...notice,
          onWay: "Ana Soto va en camino",
          staff: {
            unitLabel: "Casa 4",
            contacts: [
              { name: "Ana Soto", telHref: "tel:+56911111111", whatsappHref: "https://wa.me/1" },
              { name: "Luis Paz" },
            ],
            closeLabel: "Entregada",
            reminder: "No des pistas.",
          },
        }}
        closeAction={action}
      />,
    );
    expect(screen.getByRole("link", { name: "Llamar a Ana Soto" })).toBeInTheDocument();
    expect(screen.getByText("sin celular")).toBeInTheDocument();
    expect(screen.getByText("Ana Soto va en camino")).toBeInTheDocument();
    expect(screen.getByText("No des pistas.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entregada" })).toBeInTheDocument();
  });
});
