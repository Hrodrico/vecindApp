import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ParcelForm } from "./ParcelForm";

const registerAction = vi.fn();
const props = {
  units: [
    { value: "u4", label: "Casa 4" },
    { value: "u5", label: "Casa 5" },
  ],
  people: [
    { id: "ana", unitId: "u4", name: "Ana Soto", holder: true },
    { id: "luis", unitId: "u4", name: "Luis Soto", holder: false },
    { id: "rosa", unitId: "u5", name: "Rosa Díaz", holder: true },
  ],
  couriers: [{ id: "tienda", label: "Tienda" }],
  expected: [
    {
      id: "x1",
      unitId: "u4",
      personId: "luis",
      courier: "tienda",
      letter: false,
      instruction: "receive" as const,
      label: "Luis Soto espera una de Tienda",
    },
  ],
  photoRules: {
    maxPhotoDimension: 960,
    maxPhotoBytes: 120_000,
    photoQuality: 0.6,
    thumbDimension: 320,
    thumbMaxBytes: 30_000,
  },
  registerAction,
  uploadAction: vi.fn(),
};

async function chooseUnit(name: string) {
  const unit = screen.getByRole("combobox", { name: "Vivienda" });
  await userEvent.clear(unit);
  await userEvent.type(unit, name);
  await userEvent.click(screen.getByRole("option", { name }));
}

describe("ParcelForm", () => {
  beforeEach(() => {
    registerAction.mockReset().mockResolvedValue({
      status: "success",
      message: "Encomienda registrada: Casa 4",
      id: "e1",
      photoSrc: "/foto",
      contacts: [{ name: "Ana Soto", message: "Hola", whatsappHref: "https://wa.me/56900000000" }],
    });
  });

  it("confirma el resumen antes de guardar y después ofrece otra para la misma casa", async () => {
    render(<ParcelForm {...props} />);
    await chooseUnit("Casa 4");
    const recipient = screen.getByLabelText("Para quién es");
    // * Solo los nombres de esa casa.
    expect(within(recipient).queryByRole("option", { name: "Rosa Díaz" })).toBeNull();
    await userEvent.selectOptions(recipient, "Ana Soto");
    await userEvent.selectOptions(screen.getByLabelText("Empresa"), "Tienda");
    await userEvent.click(screen.getByRole("button", { name: "Revisar y avisar" }));

    expect(registerAction).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Revisa antes de avisar" })).toHaveFocus();
    expect(screen.getByText("1 paquete de Tienda")).toBeInTheDocument();
    expect(screen.getByText("El aviso le llega solo a Ana Soto.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Confirmar y avisar" }));
    expect(registerAction).toHaveBeenCalledWith(
      expect.objectContaining({ unitId: "u4", recipient: "ana", courier: "tienda", packages: "1" }),
    );
    expect(await screen.findByRole("link", { name: "Avisar por WhatsApp" })).toHaveAttribute(
      "href",
      "https://wa.me/56900000000",
    );

    await userEvent.click(screen.getByRole("button", { name: "Registrar otra para Casa 4" }));
    expect(screen.getByRole("combobox", { name: "Vivienda" })).toHaveValue("Casa 4");
    expect(screen.getByLabelText("Para quién es")).toHaveValue("");
  });

  it("marca lo que falta sin pasar a la confirmación", async () => {
    render(<ParcelForm {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Revisar y avisar" }));
    expect(screen.getAllByText("Este campo es requerido")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Confirmar y avisar" })).toBeNull();
  });

  it("sugiere el destinatario si alguien de la casa la anunció", async () => {
    render(<ParcelForm {...props} />);
    expect(screen.queryByText("Luis Soto espera una de Tienda")).toBeNull();
    await chooseUnit("Casa 4");
    await userEvent.click(screen.getByRole("button", { name: "Es esta" }));
    expect(screen.getByLabelText("Para quién es")).toHaveValue("luis");
    expect(screen.getByLabelText("Empresa")).toHaveValue("tienda");
    // * El botón desaparece: el foco no se pierde.
    await waitFor(() => expect(screen.getByLabelText("Empresa")).toHaveFocus());
  });

  it("advierte la que el vecino pidió no recibir, también antes de guardar", async () => {
    const expected = [
      { ...props.expected[0], instruction: "reject" as const, label: "Luis Soto pidió no recibir la de Tienda" },
    ];
    render(<ParcelForm {...props} expected={expected} />);
    await chooseUnit("Casa 4");
    expect(screen.getByText("Luis Soto pidió no recibir la de Tienda")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Es esta" })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Para quién es"), "Luis Soto");
    await userEvent.selectOptions(screen.getByLabelText("Empresa"), "Tienda");
    await userEvent.click(screen.getByRole("button", { name: "Revisar y avisar" }));
    expect(screen.getByText("Si es esa, no la recibas. Regístrala solo si es otra.")).toBeInTheDocument();
  });

  it("registra una carta certificada, sin frágil ni refrigerada", async () => {
    render(<ParcelForm {...props} />);
    await userEvent.click(screen.getByRole("radio", { name: "Carta certificada" }));
    expect(screen.queryByLabelText("Frágil")).toBeNull();
    expect(screen.getByLabelText("Cartas")).toHaveValue(1);
    await chooseUnit("Casa 4");
    await userEvent.selectOptions(screen.getByLabelText("Para quién es"), "Ana Soto");
    await userEvent.selectOptions(screen.getByLabelText("Empresa"), "Tienda");
    await userEvent.click(screen.getByRole("button", { name: "Revisar y avisar" }));
    expect(screen.getByText("1 carta certificada de Tienda")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar y avisar" }));
    expect(registerAction).toHaveBeenCalledWith(expect.objectContaining({ letter: "on" }));
  });

  it("con un nombre que no es de la casa, dice a quién se avisa", async () => {
    render(<ParcelForm {...props} />);
    await chooseUnit("Casa 4");
    await userEvent.selectOptions(screen.getByLabelText("Para quién es"), "other");
    expect(screen.getByText("Como no es de la casa, se avisa a Ana Soto.")).toBeInTheDocument();
  });
});
