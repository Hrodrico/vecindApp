import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { permitStartDays } from "@/lib/work-permits";
import type { BusySlot } from "@/types/content";
import { WorkPermitForm, type WorkPermitFormState } from "./WorkPermitForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

function renderForm(busy: BusySlot[] = []) {
  const action = vi.fn<(state: WorkPermitFormState, data: FormData) => Promise<WorkPermitFormState>>(async () => ({
    status: "idle",
  }));
  render(
    <WorkPermitForm
      action={action}
      unit={{ id: "casa-1" }}
      spots={[
        { id: "2", label: "Estacionamiento 2" },
        { id: "3", label: "Estacionamiento 3" },
      ]}
      busy={busy}
      startDays={permitStartDays("2026-12-01")}
      defaultPlate="BBCC-12"
      now="2026-12-01T15:00:00.000Z"
      locale="es-CL"
      timeZone="America/Santiago"
      submitLabel="Registrar permiso"
    />,
  );
  return action;
}

describe("WorkPermitForm", () => {
  it("envía la obra, los días, el horario, la patente y el estacionamiento", async () => {
    const action = renderForm();
    await userEvent.click(screen.getByRole("checkbox", { name: /Declaro que la administración/ }));
    await userEvent.type(screen.getByLabelText("En qué consiste la obra"), "Cambio de piso");
    await userEvent.selectOptions(screen.getByLabelText("Primer día"), "2026-12-03");
    await userEvent.selectOptions(screen.getByLabelText("Último día"), "2026-12-10");
    await userEvent.click(screen.getByRole("radio", { name: "Día y noche" }));
    await userEvent.click(screen.getByRole("radio", { name: "Estacionamiento 3" }));
    await userEvent.click(screen.getByRole("button", { name: "Registrar permiso" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(Object.fromEntries(action.mock.calls[0][1])).toMatchObject({
      unitId: "casa-1",
      description: "Cambio de piso",
      startsOn: "2026-12-03",
      endsOn: "2026-12-10",
      schedule: "all-day",
      plate: "BBCC-12",
      spotId: "3",
    });
  });

  it("solo ofrece los libres todo el período y pide elegir uno", async () => {
    const action = renderForm([{ spotId: "2", startsAt: "2026-12-04T15:00:00Z", endsAt: "2026-12-04T16:00:00Z" }]);
    expect(screen.getByRole("radio", { name: "Estacionamiento 2, ocupado" })).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText("Último día"), "2026-12-03");
    expect(screen.getByRole("radio", { name: "Estacionamiento 2" })).toBeEnabled();
    await userEvent.type(screen.getByLabelText("En qué consiste la obra"), "Piso");
    await userEvent.click(screen.getByRole("button", { name: "Registrar permiso" }));
    expect(screen.getByText("Elige un estacionamiento libre.")).toBeVisible();
    expect(action).not.toHaveBeenCalled();
  });
});
