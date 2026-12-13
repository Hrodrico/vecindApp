import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ExpectedParcelForm } from "./ExpectedParcels";

const setup = () => {
  const action = vi.fn().mockResolvedValue({ status: "success", message: "Aviso guardado" });
  render(<ExpectedParcelForm couriers={[{ id: "tienda", label: "Tienda" }]} today="2026-12-12" action={action} />);
  return { action, sent: () => Object.fromEntries(action.mock.calls[0][1] as FormData) };
};

describe("ExpectedParcelForm", () => {
  it("pide no recibir una, con cómo reconocerla", async () => {
    const { sent } = setup();
    await userEvent.selectOptions(screen.getByLabelText("Empresa"), "tienda");
    await userEvent.click(screen.getByRole("radio", { name: /^No recibirla/ }));
    await userEvent.type(screen.getByLabelText(/^Cómo reconocerla/), "Pedido 1234");
    await userEvent.click(screen.getByRole("button", { name: "Avisar" }));
    expect(sent()).toMatchObject({ courier: "tienda", instruction: "reject", note: "Pedido 1234", letter: "" });
  });

  it("una carta certificada no se puede rechazar", async () => {
    const { sent } = setup();
    await userEvent.click(screen.getByRole("radio", { name: /^No recibirla/ }));
    await userEvent.click(screen.getByRole("radio", { name: "Carta certificada" }));
    expect(screen.queryByRole("radio", { name: /^No recibirla/ })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Empresa"), "tienda");
    await userEvent.click(screen.getByRole("button", { name: "Avisar" }));
    expect(sent()).toMatchObject({ letter: "on" });
  });
});
