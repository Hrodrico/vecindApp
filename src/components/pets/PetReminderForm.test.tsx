import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ResultAction } from "@/components/ui/action-result";
import { describe, expect, it, vi } from "vitest";
import { PetReminderForm } from "./PetReminderForm";

describe("PetReminderForm", () => {
  it("parte sin elegir y pregunta antes de enviarlo a todas las casas", async () => {
    const action = vi.fn<ResultAction>(async () => ({
      status: "success",
      message: "Recordatorio enviado a 3 casas",
    }));
    render(<PetReminderForm action={action} />);
    const send = () => userEvent.click(screen.getByRole("button", { name: "Enviar recordatorio" }));
    await send();
    expect(screen.queryByRole("button", { name: "Sí, enviar" })).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("¿A quiénes?"), "dog");
    await send();
    expect(screen.getByText(/todas las casas con perros/, { selector: "p[tabindex]" })).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Sí, enviar" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(action.mock.calls[0][1].get("species")).toBe("dog");
    await waitFor(() => expect(screen.getByLabelText("¿A quiénes?")).toHaveValue(""));
  });
});
