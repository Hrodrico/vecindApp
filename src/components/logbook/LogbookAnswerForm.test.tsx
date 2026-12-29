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

  it("guardada, se lee como texto y se corrige con Editar respuesta", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Respuesta guardada." }));
    render(
      <LogbookAnswerForm action={action} id="l1" closed={false} response="Se habló con la casa">
        <p>Se habló con la casa</p>
      </LogbookAnswerForm>,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Se habló con la casa")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Editar respuesta" }));
    const field = screen.getByRole("textbox", { name: "Respuesta para la caseta" });
    expect(field).toHaveFocus();
    await userEvent.type(field, " 12");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Editar respuesta" })).toHaveFocus();
    expect(action).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Editar respuesta" }));
    expect(screen.getByRole("textbox")).toHaveValue("Se habló con la casa");
    await userEvent.type(screen.getByRole("textbox"), " 12");
    await userEvent.click(screen.getByRole("button", { name: "Guardar sin cerrar" }));
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    expect(Object.fromEntries(action.mock.calls[0][1])).toMatchObject({
      response: "Se habló con la casa 12",
      intent: "answer",
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Editar respuesta" })).toHaveFocus());
  });

  it("con la respuesta guardada, se cierra sin volver a escribirla", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Reclamo cerrado." }));
    render(<LogbookAnswerForm action={action} id="l1" closed={false} response="Listo" />);
    await userEvent.click(screen.getByRole("button", { name: "Cerrar reclamo" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(Object.fromEntries(action.mock.calls[0][1])).toMatchObject({ response: "Listo", intent: "close" });
  });

  it("uno cerrado solo se reabre", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Reclamo reabierto." }));
    render(<LogbookAnswerForm action={action} id="l1" closed response="Listo" />);
    expect(screen.queryByRole("textbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reabrir reclamo" }));
    await waitFor(() => expect(action.mock.calls[0][1].get("intent")).toBe("reopen"));
  });
});
