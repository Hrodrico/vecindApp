import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notify } from "@/components/ui/notify";
import { VisitorPassCard, type VisitorPassItem } from "./VisitorPassCard";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("./pass-qr", async (original) => ({
  ...(await original<typeof import("./pass-qr")>()),
  passImageFile: async () => new File(["qr"], "qr-de-visita.png", { type: "image/png" }),
}));

const item: VisitorPassItem = {
  id: "p1",
  name: "Ana Soto",
  dayLabel: "Hoy",
  detail: "RUT 12.345.678-5 · Sin vehículo",
  skipCall: false,
  qr: {
    image: { code: "acceso-previo:p1", communityName: "Condominio", name: "Ana Soto", day: "lunes, 14 de diciembre" },
    message: "Hola, Ana.",
  },
};

/** Un equipo que comparte archivos, táctil o no. */
function device(touch: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches: touch }));
  Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
}

describe("VisitorPassCard", () => {
  const write = vi.fn(async () => {});
  beforeEach(() => {
    vi.stubGlobal(
      "ClipboardItem",
      class {
        constructor(readonly data: Record<string, unknown>) {}
      },
    );
    Object.defineProperty(navigator, "clipboard", { value: { write }, configurable: true });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "canShare");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("en el celular envía el QR por el menú Compartir", () => {
    device(true);
    render(<VisitorPassCard item={item} cancelAction={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Enviar QR" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Copiar QR" })).toBeNull();
  });

  it("en un computador copia solo la imagen, aunque tenga menú Compartir", async () => {
    device(false);
    render(<VisitorPassCard item={item} cancelAction={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Enviar QR" })).toBeNull();
    expect(screen.getByRole("button", { name: "Descargar QR" })).toBeVisible();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copiar QR" })));
    expect(write).toHaveBeenCalledWith([expect.objectContaining({ data: { "image/png": expect.any(Promise) } })]);
    expect(notify.success).toHaveBeenCalledWith("QR copiado: pégalo en el chat");
  });

  it("una empresa no lleva QR, pero se puede anular", () => {
    device(false);
    render(
      <VisitorPassCard
        item={{ ...item, name: "Aires Sur", contact: "Luis Rojas", qr: undefined }}
        cancelAction={vi.fn()}
      />,
    );
    expect(screen.getByText("A cargo de Luis Rojas")).toBeVisible();
    expect(screen.queryByText("Ver QR")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Opciones de Aires Sur" })).toBeVisible();
  });

  it("ya usada, no ofrece el QR ni anularla", () => {
    device(true);
    render(<VisitorPassCard item={{ ...item, usedLabel: "Entró: Hoy, 15:20" }} cancelAction={vi.fn()} />);
    expect(screen.getByText("Entró: Hoy, 15:20")).toBeVisible();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
