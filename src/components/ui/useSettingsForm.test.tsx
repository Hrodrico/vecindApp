import { renderToString } from "react-dom/server";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConciergeSettingsForm } from "@/components/concierge/ConciergeSettingsForm";
import { FrequentLimitForm } from "@/components/visitors/FrequentLimitForm";
import type { ResultAction } from "./action-result";
import { notify } from "./notify";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());

const off = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-disabled") === "true";

describe("formulario de ajustes", () => {
  it("el botón se enciende al cambiar algo y se apaga al guardar, con lo guardado a la vista", async () => {
    const action = vi.fn<ResultAction>(async () => ({ status: "success", message: "Límite guardado." }));
    render(<FrequentLimitForm limit={5} action={action} />);
    const field = screen.getByLabelText("Máximo por vivienda");
    expect(off("Guardar")).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(action).not.toHaveBeenCalled();

    await userEvent.clear(field);
    await userEvent.type(field, "8");
    expect(off("Guardar")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledExactlyOnceWith("Límite guardado."));
    expect(action.mock.calls[0][1].get("limit")).toBe("8");
    await waitFor(() => expect(off("Guardar")).toBe(true));
    expect(field).toHaveValue(8);
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveFocus();

    // * Volver a lo guardado tampoco es un cambio.
    await userEvent.clear(field);
    await userEvent.type(field, "5");
    expect(off("Guardar")).toBe(false);
    await userEvent.clear(field);
    await userEvent.type(field, "8");
    expect(off("Guardar")).toBe(true);
  });

  it("con un error conserva lo escrito y el botón sigue encendido", async () => {
    render(<FrequentLimitForm limit={5} action={async () => ({ status: "error", message: "No se pudo guardar." })} />);
    const field = screen.getByLabelText("Máximo por vivienda");
    await userEvent.clear(field);
    await userEvent.type(field, "9");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("No se pudo guardar.")).toBeInTheDocument();
    expect(field).toHaveValue(9);
    expect(off("Guardar")).toBe(false);
  });

  it('al volver con "atrás", lo que el navegador repuso sin guardar cuenta como cambio', async () => {
    const form = <FrequentLimitForm limit={5} action={vi.fn()} />;
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(form);
    // * El navegador repone el valor antes de que React tome la página.
    container.querySelector<HTMLInputElement>("input[name=limit]")!.value = "8";
    render(form, { container, hydrate: true });
    await waitFor(() => expect(off("Guardar")).toBe(false));
  });

  it("nota también lo que se elige en una ventana (la hora del turno)", async () => {
    render(
      <ConciergeSettingsForm
        pinLength={4}
        pinLengths={[4, 6]}
        shiftCounts={[1, 2]}
        shiftTimes={["08:00", "20:00"]}
        action={vi.fn()}
      />,
    );
    expect(off("Guardar configuración")).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Elegir la hora" }));
    await userEvent.click(screen.getByRole("button", { name: "07", hidden: true }));
    await waitFor(() => expect(off("Guardar configuración")).toBe(false));
  });
});
