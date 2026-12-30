import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ResultAction } from "@/components/ui/action-result";
import { describe, expect, it, vi } from "vitest";
import { UnitPersonCard, type UnitPersonItem } from "./UnitPersonCard";

const person: UnitPersonItem = {
  id: "ana",
  name: "Ana Pérez",
  relation: "tenant",
  relationLabel: "Arrendatario",
  contact: "ana@demo.invalid",
  fields: { name: "Ana Pérez", email: "ana@demo.invalid", phone: "", rut: "", foreignDocument: "", role: "resident" },
  isSelf: false,
};

const ok = vi.fn(async () => ({ status: "success" as const, message: "Listo." }));
const props = {
  person,
  unitId: "u77",
  unitLabel: "Casa 77",
  roleOptions: [
    { value: "resident", label: "Vecino" },
    { value: "committee", label: "Comité" },
  ],
  relationOptions: [
    { value: "owner", label: "Propietario" },
    { value: "tenant", label: "Arrendatario" },
  ],
  moveOptions: [{ value: "u14", label: "Casa 14" }],
  household: {
    vehicles: [{ value: "v1", label: "BBCC-12" }],
    pets: [{ value: "m1", label: "Michi (gato)" }],
    leaving: { preset: "all" as const, choose: false },
  },
  saveAction: ok,
  moveAction: ok,
  removeAction: ok,
  setActiveAction: ok,
};

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Opciones de Ana Pérez" }));

describe("UnitPersonCard", () => {
  it("ofrece editar, cambiar de vivienda, quitar y dar de baja", () => {
    render(<UnitPersonCard {...props} />);
    openMenu();
    for (const name of ["Editar datos", "Cambiar de vivienda", "Quitar de esta vivienda", "Dar de baja"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("si nadie se queda, se va todo y no se pregunta", () => {
    render(<UnitPersonCard {...props} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar de vivienda" }));
    expect(screen.getByText(/Se lleva los vehículos y las mascotas de la casa/)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("al quitarla de la casa también sale lo de la casa, o se pregunta si otro titular se queda", () => {
    const { rerender } = render(<UnitPersonCard {...props} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Quitar de esta vivienda" }));
    expect(screen.getByText(/También salen de la casa 1 vehículo y 1 mascota\./)).toBeInTheDocument();
    expect(screen.getByText(/se cancelan sus reservas futuras/)).toBeInTheDocument();

    rerender(<UnitPersonCard {...props} household={{ ...props.household, leaving: { choose: true } }} />);
    expect(screen.queryByText(/se cancelan sus reservas futuras/)).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Todo: 1 vehículo y 1 mascota" })).toBeRequired();
  });

  it("al dar de baja dice qué más sale; si otro titular se queda, hay que elegir y se puede llevar solo algunos", () => {
    const { rerender } = render(<UnitPersonCard {...props} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Dar de baja" }));
    expect(screen.getByText(/También salen de la casa 1 vehículo y 1 mascota\./)).toBeInTheDocument();

    rerender(<UnitPersonCard {...props} household={{ ...props.household, leaving: { choose: true } }} />);
    expect(screen.queryByText(/También salen/)).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Todo: 1 vehículo y 1 mascota" })).toBeRequired();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Solo algunos" }));
    expect(screen.getByRole("checkbox", { name: "BBCC-12" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Michi (gato)" })).not.toBeChecked();

    rerender(<UnitPersonCard {...props} household={{ vehicles: [], pets: [], leaving: { choose: true } }} />);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("si la mudanza falla, conserva la casa, la relación y lo que se lleva", async () => {
    const moveAction = vi.fn<ResultAction>(async () => ({
      status: "error",
      message: "No caben sus visitas frecuentes.",
    }));
    render(
      <UnitPersonCard
        {...props}
        moveAction={moveAction}
        household={{ ...props.household, leaving: { choose: true } }}
      />,
    );
    openMenu();
    await userEvent.click(screen.getByRole("button", { name: "Cambiar de vivienda" }));
    const panel = within(screen.getByRole("region", { name: "Cambiar de vivienda" }));
    const move = panel.getByRole("button", { name: "Cambiar de vivienda" });
    await userEvent.selectOptions(panel.getByLabelText("Nueva vivienda"), "u14");
    await userEvent.selectOptions(panel.getByLabelText("Relación con la nueva vivienda"), "owner");
    await userEvent.click(panel.getByRole("radio", { name: "Solo algunos" }));

    // * Sin marcar ninguno no se envía, y lo dice junto a las casillas.
    await userEvent.click(move);
    expect(panel.getByText("Marca al menos uno.")).toBeInTheDocument();
    expect(moveAction).not.toHaveBeenCalled();

    const pet = within(panel.getByRole("group", { name: "¿Cuáles se lleva?" })).getByRole("checkbox", {
      name: "Michi (gato)",
    });
    await userEvent.click(pet);
    await userEvent.click(move);
    expect(await panel.findByText("No caben sus visitas frecuentes.")).toBeInTheDocument();
    expect(panel.getByLabelText("Nueva vivienda")).toHaveValue("u14");
    expect(panel.getByLabelText("Relación con la nueva vivienda")).toHaveValue("owner");
    expect(panel.getByRole("radio", { name: "Solo algunos" })).toBeChecked();
    expect(pet).toBeChecked();
    expect(moveAction.mock.calls[0][1].getAll("petId")).toEqual(["m1"]);
  });

  it("el dueño de una casa arrendada aparece como que no vive ahí", () => {
    render(<UnitPersonCard {...props} person={{ ...person, relationLabel: "Propietario", livesElsewhere: true }} />);
    expect(screen.getByText(/Propietario · no vive aquí/)).toBeInTheDocument();
  });

  it("bloquear solo aparece con la acción (super administrador) y una bloqueada se marca y se desbloquea", () => {
    const { rerender, unmount } = render(<UnitPersonCard {...props} />);
    openMenu();
    expect(screen.queryByRole("button", { name: "Bloquear" })).not.toBeInTheDocument();

    rerender(<UnitPersonCard {...props} blockAction={ok} />);
    fireEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    expect(screen.getByText(/queda como vecino sin voz/)).toBeInTheDocument();

    unmount();
    render(<UnitPersonCard {...props} person={{ ...person, blocked: true }} blockAction={ok} />);
    expect(screen.getByText("Bloqueado")).toBeInTheDocument();
    openMenu();
    expect(screen.getByRole("button", { name: "Desbloquear" })).toBeInTheDocument();
  });

  it("en el RUT no deja escribir letras, salvo la K final", () => {
    render(<UnitPersonCard {...props} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Editar datos" }));
    fireEvent.change(screen.getByLabelText(/^RUT/), { target: { value: "1x2.345.678-5" } });
    expect(screen.getByLabelText(/^RUT/)).toHaveValue("12.345.678-5");
  });

  it("la propia cuenta no se quita ni se da de baja", () => {
    render(
      <UnitPersonCard
        {...props}
        person={{ ...person, isSelf: true, roleLockedReason: "No puedes cambiar tu propio perfil." }}
      />,
    );
    openMenu();
    expect(screen.queryByRole("button", { name: "Dar de baja" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar datos" }));
    expect(screen.getByLabelText("Perfil en la app")).toBeDisabled();
  });

  it("la mudanza elige la vivienda nueva", () => {
    render(<UnitPersonCard {...props} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar de vivienda" }));
    const panel = screen.getByRole("region", { name: "Cambiar de vivienda" });
    expect(within(panel).getByRole("option", { name: "Casa 14" })).toBeInTheDocument();
  });

  it("al editar, marca en rojo un correo inválido al salir del campo", () => {
    render(<UnitPersonCard {...props} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Editar datos" }));
    const email = screen.getByLabelText(/^Correo/);
    fireEvent.change(email, { target: { value: "ana@" } });
    fireEvent.blur(email);
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/El correo no es válido/)).toBeInTheDocument();
  });
});

describe("UnitPersonCard: residente extranjero", () => {
  it("con la casilla de extranjero, pide pasaporte en vez de RUT", () => {
    render(<UnitPersonCard {...props} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Editar datos" }));
    fireEvent.click(screen.getByLabelText("Es extranjero (sin RUT chileno)"));
    const document = screen.getByLabelText(/^Pasaporte o documento/);
    fireEvent.change(document, { target: { value: "x1" } });
    fireEvent.blur(document);
    expect(screen.getByText(/4 a 20 letras y números/)).toBeInTheDocument();
  });
});

describe("UnitPersonCard: restablecer ingreso seguro", () => {
  it("aparece solo si tiene ingreso seguro y quien mira puede restablecerlo", () => {
    const { rerender } = render(
      <UnitPersonCard {...props} person={{ ...person, secureLogin: "app de códigos" }} resetLoginAction={ok} />,
    );
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Restablecer ingreso seguro" }));
    expect(screen.getByText(/se borran su app de códigos/)).toBeInTheDocument();

    rerender(<UnitPersonCard {...props} person={person} resetLoginAction={ok} />);
    expect(screen.queryByRole("button", { name: "Restablecer ingreso seguro" })).not.toBeInTheDocument();
  });
});
