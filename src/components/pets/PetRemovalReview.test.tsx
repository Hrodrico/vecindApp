import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PetRemovalForm } from "./PetRemovalForm";
import { PetRemovalReview } from "./PetRemovalReview";

const request = {
  id: "s1",
  petId: "p1",
  reason: "No es nuestra",
  note: "Es de la calle",
  detail: "Ana Pérez · Hoy, 09:15",
};
const ok = () =>
  vi.fn(async (_state: unknown, data: FormData) => ({ status: "success" as const, message: [...data.keys()].join() }));

describe("PetRemovalReview", () => {
  it("autorizarla se confirma antes", async () => {
    const action = ok();
    render(<PetRemovalReview name="Michi" request={request} action={action} />);
    expect(screen.getByText("No es nuestra: Es de la calle")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Autorizar la baja" }));
    expect(action).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Sí, autorizar" }));
    expect(action.mock.calls[0][1].get("approve")).toBe("true");
  });

  it("no autorizarla pide escribir por qué", async () => {
    const action = ok();
    render(<PetRemovalReview name="Michi" request={request} action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "No autorizar" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));
    expect(action).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("¿Por qué no se autoriza?"), "Lo vimos en la casa");
    await userEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));
    const data = action.mock.calls[0][1];
    expect([data.get("approve"), data.get("reply")]).toEqual(["false", "Lo vimos en la casa"]);
  });

  it("el foco pasa al campo y, al volver, al botón que lo abrió", async () => {
    render(<PetRemovalReview name="Michi" request={request} action={ok()} />);
    await userEvent.click(screen.getByRole("button", { name: "No autorizar" }));
    expect(screen.getByLabelText("¿Por qué no se autoriza?")).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByRole("button", { name: "No autorizar" })).toHaveFocus();
  });
});

describe("PetRemovalForm", () => {
  it("con Otro, el motivo escrito es obligatorio", async () => {
    render(<PetRemovalForm petId="p1" name="Michi" action={ok()} />);
    expect(screen.getByLabelText(/^Detalle/)).not.toBeRequired();
    await userEvent.selectOptions(screen.getByLabelText("¿Por qué?"), "other");
    expect(screen.getByLabelText("Cuéntanos el motivo")).toBeRequired();
  });
});
