import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FrequentVisitorForm } from "./FrequentVisitorForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const relationOptions = [{ value: "family", label: "Familiar" }];

describe("FrequentVisitorForm", () => {
  it("no envía sin nombre, apellido ni un RUT válido, y marca el primer error", () => {
    const action = vi.fn(async () => ({ status: "idle" as const }));
    render(
      <FrequentVisitorForm
        action={action}
        unit={{ id: "casa-1" }}
        relationOptions={relationOptions}
        submitLabel="Pedir visita frecuente"
        idPrefix="test"
      />,
    );
    fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "12.345.678-9" } });
    fireEvent.click(screen.getByRole("button", { name: "Pedir visita frecuente" }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nombre")).toHaveFocus();
    expect(screen.getByLabelText("RUT")).toHaveAttribute("aria-invalid", "true");
  });

  it("relación y patente son opcionales; la vivienda del vecino va fija", async () => {
    const action = vi.fn(async () => ({ status: "idle" as const }));
    render(
      <FrequentVisitorForm
        action={action}
        unit={{ id: "casa-1" }}
        relationOptions={relationOptions}
        submitLabel="Pedir visita frecuente"
        idPrefix="test"
      />,
    );
    expect(screen.queryByRole("combobox", { name: "Vivienda" })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Prefiero no decirla" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: "Pérez" } });
    fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "12.345.678-5" } });
    fireEvent.click(screen.getByRole("button", { name: "Pedir visita frecuente" }));
    await vi.waitFor(() => expect(action).toHaveBeenCalled());
    const formData = (action.mock.calls[0] as unknown as [unknown, FormData])[1];
    expect(Object.fromEntries(formData)).toMatchObject({ unitId: "casa-1", firstName: "Ana", relation: "", plate: "" });
  });
});
