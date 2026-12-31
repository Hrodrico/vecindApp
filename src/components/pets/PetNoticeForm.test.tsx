import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PetNoticeForm } from "./PetNoticeForm";

describe("PetNoticeForm", () => {
  it("si no se pudo enviar, conserva lo elegido", async () => {
    render(
      <PetNoticeForm
        petId="m1"
        name="Michi"
        species="cat"
        replaces={false}
        term="concierge"
        reports={[{ value: "r1", label: "Gato suelto, plaza" }]}
        action={async () => ({ status: "error", message: "No se pudo enviar." })}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText(/que avisó un residente/), "r1");
    await userEvent.selectOptions(screen.getByLabelText("¿Qué pasó?"), "waste");
    await userEvent.click(screen.getByRole("checkbox", { name: /Alguien vio a Michi/ }));
    await userEvent.click(screen.getByRole("button", { name: "Avisar al responsable" }));
    expect(await screen.findByText("No se pudo enviar.")).toBeInTheDocument();
    expect(screen.getByLabelText(/que avisó un residente/)).toHaveValue("r1");
    expect(screen.getByLabelText("¿Qué pasó?")).toHaveValue("waste");
    expect(screen.getByRole("checkbox", { name: /Alguien vio a Michi/ })).toBeChecked();
  });
});
