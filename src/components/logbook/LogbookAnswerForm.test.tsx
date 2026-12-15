import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ResultAction } from "@/components/ui/action-result";
import { LogbookAnswerForm } from "./LogbookAnswerForm";

describe("LogbookAnswerForm", () => {
  it("responde y cierra con el botón principal", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Reclamo cerrado." }));
    render(<LogbookAnswerForm action={action} id="l1" closed={false} response={null} />);
    expect(screen.getByRole("button", { name: "Guardar sin cerrar" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Respuesta para la caseta" }), "Se habló con la casa");
    await userEvent.click(screen.getByRole("button", { name: "Responder y cerrar" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(Object.fromEntries(action.mock.calls[0][1])).toMatchObject({
      id: "l1",
      response: "Se habló con la casa",
      intent: "close",
    });
  });

  it("uno cerrado solo se reabre", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Reclamo reabierto." }));
    render(<LogbookAnswerForm action={action} id="l1" closed response="Listo" />);
    expect(screen.queryByRole("textbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reabrir reclamo" }));
    await waitFor(() => expect(action.mock.calls[0][1].get("intent")).toBe("reopen"));
  });
});
