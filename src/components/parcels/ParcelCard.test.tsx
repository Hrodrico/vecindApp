import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ParcelCard } from "./ParcelCard";
import type { ParcelItem } from "./types";

const ok = () => vi.fn().mockResolvedValue({ status: "success", message: "Listo" });
const item: ParcelItem = {
  id: "e1",
  title: "Casa 4",
  subtitle: "Ana Soto",
  lines: ["2 paquetes de Tienda"],
  fragile: false,
  refrigerated: false,
  letter: false,
  important: false,
  late: false,
  notMine: false,
  status: "pending",
  statusLabel: "Por entregar",
  recipientName: "Ana Soto",
  staff: {
    fields: { unitId: "u4", recipient: "ana", recipientName: "" },
    contacts: [{ name: "Ana Soto", message: "Hola Ana" }],
    pickups: [
      { value: "ana", label: "Ana Soto", hint: "Destinatario", recipient: true },
      { value: "luis", label: "Luis Soto", recipient: false },
    ],
  },
  searchText: "",
};
const staffActions = () => ({
  units: [{ value: "u4", label: "Casa 4" }],
  people: [{ id: "ana", unitId: "u4", name: "Ana Soto", holder: true }],
  deliver: ok(),
  correct: ok(),
  close: ok(),
  note: ok(),
});
const ownerActions = () => ({ reject: ok(), authorize: ok(), unauthorize: ok() });

describe("ParcelCard en la caseta", () => {
  it("entrega a quien la retira y avisa si no es el destinatario", async () => {
    const staff = staffActions();
    render(<ParcelCard item={item} staff={staff} />);
    expect(screen.getByText("Sin celular: pide a la administración que lo agregue.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Entregar" }));
    expect(screen.getByRole("button", { name: "Confirmar entrega" })).toBeDisabled();

    await userEvent.click(screen.getByRole("radio", { name: /Ana Soto/ }));
    expect(screen.queryByText("Es para Ana Soto")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: /Luis Soto/ }));
    expect(screen.getByText("Es para Ana Soto")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Confirmar entrega" }));
    const formData = staff.deliver.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(formData)).toEqual({ id: "e1", pickup: "luis" });
  });

  it("si el vecino dijo que no es suya, primero se corrige", async () => {
    render(<ParcelCard item={{ ...item, notMine: true }} staff={staffActions()} />);
    expect(screen.queryByRole("button", { name: "Entregar" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Corregir destinatario" }));
    expect(screen.getByRole("button", { name: "Guardar destinatario" })).toBeInTheDocument();
  });

  it("cerrar sin entregar propone la observación según el motivo y se puede cambiar", async () => {
    const staff = staffActions();
    render(<ParcelCard item={item} staff={staff} />);
    await userEvent.click(screen.getByRole("button", { name: /^Opciones de la encomienda/ }));
    await userEvent.click(screen.getByRole("button", { name: "Cerrar sin entregar" }));
    await userEvent.selectOptions(screen.getByLabelText("Motivo"), "moved");
    const note = screen.getByLabelText("Observación");
    expect(note).toHaveValue("El destinatario ya no vive en esta casa.");
    await userEvent.clear(note);
    await userEvent.type(note, "Está en la oficina");
    await userEvent.click(screen.getAllByRole("button", { name: "Cerrar sin entregar" }).at(-1)!);
    const formData = staff.close.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(formData)).toEqual({ id: "e1", reason: "moved", note: "Está en la oficina" });
  });
});

describe("ParcelCard de una carta certificada", () => {
  it("se distingue de una encomienda importante", () => {
    const { rerender } = render(<ParcelCard item={{ ...item, letter: true, important: true }} />);
    expect(screen.getByText("Carta certificada")).toBeInTheDocument();
    rerender(<ParcelCard item={{ ...item, important: true }} />);
    expect(screen.getByText("Importante")).toBeInTheDocument();
  });
});

describe("ParcelCard de un hogar anterior", () => {
  it("la caseta no la entrega ni avisa: corrige el destinatario, que hay que elegir", async () => {
    render(<ParcelCard item={{ ...item, previousHousehold: true }} staff={staffActions()} />);
    expect(screen.getByText("Llegó antes que quienes viven ahora en la casa")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Entregar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Corregir destinatario" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /WhatsApp/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Corregir destinatario" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar destinatario" }));
    expect(screen.getByText("Este campo es requerido")).toBeInTheDocument();
  });
});

describe("ParcelCard del destinatario", () => {
  const own = { ...item, title: "2 paquetes de Tienda", subtitle: undefined, staff: undefined };

  it("autoriza a alguien de fuera con su documento", async () => {
    const owner = ownerActions();
    render(<ParcelCard item={own} owner={owner} />);
    await userEvent.click(screen.getByRole("button", { name: "Autorizar a otra persona" }));
    await userEvent.type(screen.getByLabelText("Nombre"), "Rosa");
    await userEvent.type(screen.getByLabelText("Apellido"), "Díaz");
    await userEvent.click(screen.getByRole("button", { name: "Autorizar" }));
    expect(owner.authorize).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("RUT"), "111111111");
    await userEvent.click(screen.getByRole("button", { name: "Autorizar" }));
    const formData = owner.authorize.mock.calls[0][1] as FormData;
    expect(formData.get("rut")).toBe("11.111.111-1");
  });

  it("pide confirmar que no es suya y, en revisión, no ofrece acciones", async () => {
    const owner = ownerActions();
    const { rerender } = render(<ParcelCard item={own} owner={owner} />);
    await userEvent.click(screen.getByRole("button", { name: "No es mío" }));
    expect(owner.reject).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Sí, no es mía" }));
    expect(owner.reject).toHaveBeenCalledOnce();

    rerender(<ParcelCard item={{ ...own, notMine: true }} owner={owner} />);
    expect(screen.queryByRole("button", { name: "No es mío" })).toBeNull();
    expect(screen.getByText(/está revisando para quién es/)).toBeInTheDocument();
  });

  it("ya retirada no tiene acciones", () => {
    render(<ParcelCard item={{ ...own, status: "delivered", statusLabel: "Entregada" }} />);
    expect(screen.getByText("Entregada")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
