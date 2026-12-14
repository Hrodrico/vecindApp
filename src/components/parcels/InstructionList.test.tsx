import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InstructionList } from "./InstructionList";

const base = { unitLabel: "Casa 4", personName: "Ana Soto", detail: "Tienda, hoy" };

describe("InstructionList", () => {
  it("pide confirmar que no se recibió y solo lo ofrece en las que hay que rechazar", async () => {
    const refuse = vi.fn().mockResolvedValue({ status: "success", message: "Listo" });
    render(
      <InstructionList
        items={[
          { ...base, id: "x1", reject: true, note: "Pedido 1234" },
          { ...base, id: "x2", reject: false },
        ]}
        refuseAction={refuse}
      />,
    );
    expect(screen.getByText("No recibir")).toBeInTheDocument();
    expect(screen.getByText("Importante")).toBeInTheDocument();
    expect(screen.getByText("Pedido 1234")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "La rechacé" }));
    expect(refuse).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Sí, la rechacé" }));
    expect(Object.fromEntries(refuse.mock.calls[0][1] as FormData)).toEqual({ id: "x1" });
  });
});
