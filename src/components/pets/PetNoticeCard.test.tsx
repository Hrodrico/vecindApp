import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ActionResult, ResultAction } from "@/components/ui/action-result";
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

  it("«No es la mía» pregunta antes de cerrar el aviso y se puede volver", async () => {
    const user = userEvent.setup();
    let finish: (result: ActionResult) => void = () => {};
    const answer = vi.fn<ResultAction>(() => new Promise((done) => (finish = done)));
    render(
      <PetNoticeCard
        notice={{
          ...notice,
          answers: [
            { value: "resolved", label: "Ya está en casa" },
            { value: "not-ours", label: "No es la mía", confirm: { question: "¿No es Rocco?", button: "Sí, cerrar" } },
          ],
        }}
        answerAction={answer}
      />,
    );
    await user.click(screen.getByRole("button", { name: "No es la mía" }));
    expect(answer).not.toHaveBeenCalled();
    expect(screen.getByText("¿No es Rocco?")).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByRole("button", { name: "No es la mía" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "No es la mía" }));
    await user.click(screen.getByRole("button", { name: "Sí, cerrar" }));
    expect(Object.fromEntries(answer.mock.calls[0][1])).toEqual({ id: "a1", answer: "not-ours" });
    // * Mientras se envía, no se puede tocar otra respuesta.
    for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
    await act(async () => finish({ status: "success", message: "" }));
    expect(answer).toHaveBeenCalledTimes(1);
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
