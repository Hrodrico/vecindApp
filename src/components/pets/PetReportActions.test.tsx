import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ResultAction } from "@/components/ui/action-result";
import { describe, expect, it, vi } from "vitest";
import { takeLogbookDraft } from "@/lib/logbook-draft";
import { PetReportActions } from "./PetReportActions";

const setup = () => {
  const action = vi.fn<ResultAction>(async () => ({
    status: "success",
    message: "Aviso cerrado",
  }));
  render(<PetReportActions id="r1" draft={{ text: "Gato suelto. Plaza" }} logbookHref="#libro" action={action} />);
  return action;
};

describe("PetReportActions", () => {
  it("ir al libro lleva el aviso, sin cerrarlo", async () => {
    const action = setup();
    await userEvent.click(screen.getByRole("link", { name: /anotar en el libro/ }));
    expect(takeLogbookDraft()).toEqual({ text: "Gato suelto. Plaza", reportId: "r1" });
    expect(action).not.toHaveBeenCalled();
  });

  it('"Ya no está ahí" pregunta antes de cerrar, y se puede volver', async () => {
    const action = setup();
    await userEvent.click(screen.getByRole("button", { name: "Ya no está ahí" }));
    expect(screen.getByText(/El aviso se cierra/)).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByRole("button", { name: "Ya no está ahí" })).toHaveFocus();
    expect(action).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Ya no está ahí" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cerrar" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(action.mock.calls[0][1].get("id")).toBe("r1");
  });
});
