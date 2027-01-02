import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnnouncementRules } from "@/types/site";
import { AnnouncementComposer } from "./AnnouncementComposer";
import type { AnnouncementFormState } from "./types";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
// * jsdom no tiene canvas: la compresión se prueba aparte (lib/image-compress.test.ts).
vi.mock("@/lib/image-compress", () => ({ compressPhoto: vi.fn(async () => ({})), appendPhoto: vi.fn() }));

const rules: AnnouncementRules = {
  maxPhotos: 2,
  maxDocumentBytes: 1000,
  maxPhotoDimension: 1280,
  maxPhotoBytes: 300_000,
  photoQuality: 0.7,
  thumbDimension: 480,
  thumbMaxBytes: 60_000,
};
const ok = async (): Promise<AnnouncementFormState> => ({ status: "success", message: "" });

function setup(overrides: Partial<Parameters<typeof AnnouncementComposer>[0]> = {}) {
  const props = {
    units: [
      { value: "u1", label: "Casa 1" },
      { value: "u2", label: "Casa 2" },
    ],
    phrases: {
      works: [
        { label: "Luz", title: "Vienen a medir la luz", body: "Deja libre el medidor." },
        { label: "Agua", title: "Vienen a medir el agua", body: "Pasa casa por casa." },
      ],
      service: [],
      lost_found: [],
      notice: [],
    },
    rules,
    today: "2026-12-14",
    night: false,
    canPush: true,
    startAction: vi.fn(async (): Promise<AnnouncementFormState & { id?: string }> => ({
      status: "success",
      message: "",
      id: "a1",
    })),
    uploadAction: vi.fn(ok),
    documentAction: vi.fn(ok),
    publishAction: vi.fn(async (): Promise<AnnouncementFormState> => ({ status: "success", message: "Listo." })),
    discardAction: vi.fn(async () => {}),
    detailBase: "/avisos",
    ...overrides,
  };
  render(<AnnouncementComposer {...props} />);
  return props;
}

const publish = () => userEvent.click(screen.getByRole("button", { name: "Publicar aviso" }));
const title = () => screen.getByRole("textbox", { name: "Título" });
const detail = () => screen.getByRole("textbox", { name: /^Detalle/ });

beforeEach(() => {
  push.mockClear();
  URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`);
  URL.revokeObjectURL = vi.fn();
});

describe("AnnouncementComposer", () => {
  it("con una frase lista se publica en dos toques: hoy, a todos y sin avisar al celular", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("button", { name: "Luz" }));
    await publish();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/avisos/a1?publicado=1"));
    expect(props.startAction).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "works",
        title: "Vienen a medir la luz",
        eventOn: "2026-12-14",
        visibleUntil: "2026-12-14",
        audience: "all",
        push: false,
      }),
    );
    expect(props.publishAction).toHaveBeenCalledWith("a1");
  });

  it("un aviso rápido parte con su tipo, su texto y hasta cuándo se ve, sin avisar al celular", async () => {
    const props = setup({
      template: { kind: "service", title: "Sala de basura cerrada", body: "Abre mañana.", visibleDays: 1, push: false },
    });
    expect(screen.getByRole("radio", { name: "Cortes y seguridad" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Avisar también al celular/ })).not.toBeChecked();
    await publish();
    await waitFor(() =>
      expect(props.startAction).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "service",
          title: "Sala de basura cerrada",
          body: "Abre mañana.",
          eventOn: "2026-12-14",
          visibleUntil: "2026-12-15",
          push: false,
        }),
      ),
    );
  });

  describe("con un documento adjunto", () => {
    const introduction = {
      template: { kind: "notice", title: "Reemplazo", body: "Ana Soto.", visibleDays: 7, push: false },
      attachment: { href: "/conserjes/ficha/c1", name: "Ficha Ana Soto.pdf" },
    } as const;
    const respond = (body: string, type: string) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(body, { headers: { "Content-Type": type } })),
      );
    afterEach(() => vi.unstubAllGlobals());

    it("lo descarga solo, no deja publicar antes de que llegue y lo publica con el aviso", async () => {
      respond("%PDF-1.7", "application/pdf");
      const props = setup(introduction);
      expect(screen.getByRole("button", { name: "Publicar aviso" })).toBeDisabled();
      expect(await screen.findByText("Ficha Ana Soto.pdf")).toBeInTheDocument();
      await publish();
      await waitFor(() => expect(props.documentAction).toHaveBeenCalled());
      const [sent] = vi.mocked(props.documentAction).mock.calls[0] as unknown as [FormData];
      expect((sent.get("document") as File).name).toBe("Ficha Ana Soto.pdf");
    });

    it("si no llega un PDF (ej: la sesión venció), lo dice y se puede publicar igual", async () => {
      respond("<html>", "text/html");
      const props = setup(introduction);
      expect(await screen.findByText(/No se pudo adjuntar la ficha/)).toBeInTheDocument();
      await publish();
      await waitFor(() => expect(props.publishAction).toHaveBeenCalled());
      expect(props.documentAction).not.toHaveBeenCalled();
    });

    it("la foto llega como una elegida, y si falla se puede publicar igual", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (href: string) =>
          href.includes("fotos")
            ? new Response("no", { status: 404 })
            : new Response("%PDF-1.7", { headers: { "Content-Type": "application/pdf" } }),
        ),
      );
      const props = setup({ ...introduction, attachedPhoto: { href: "/conserjes/fotos/c1", name: "Foto Ana Soto" } });
      expect(await screen.findByText(/No se pudo adjuntar la foto/)).toBeInTheDocument();
      await publish();
      await waitFor(() => expect(props.publishAction).toHaveBeenCalled());
    });

    it("no lo envía si el aviso deja de ser un comunicado", async () => {
      respond("%PDF-1.7", "application/pdf");
      const props = setup(introduction);
      await screen.findByText("Ficha Ana Soto.pdf");
      await userEvent.click(screen.getByRole("radio", { name: "Cortes y seguridad" }));
      await publish();
      await waitFor(() => expect(props.publishAction).toHaveBeenCalled());
      expect(props.documentAction).not.toHaveBeenCalled();
    });
  });

  it("al agregar o quitar viviendas y quitar el PDF, el foco sigue en el formulario", async () => {
    setup();
    await userEvent.click(screen.getByText("A quién y hasta cuándo"));
    await userEvent.click(screen.getByRole("radio", { name: "Solo a algunas viviendas" }));
    const unit = () => screen.getByRole("combobox", { name: "Agregar una vivienda" });
    await userEvent.type(unit(), "1{Enter}");
    await waitFor(() => expect(unit()).toHaveFocus());
    await userEvent.type(unit(), "2{Enter}");
    // * El foco vuelve al campo en el cuadro siguiente: sin esperarlo, en un equipo lento le ganaba al de "Quitar".
    await waitFor(() => expect(unit()).toHaveFocus());
    await userEvent.click(await screen.findByRole("button", { name: "Quitar Casa 1" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Quitar Casa 2" })).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "Quitar Casa 2" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "Solo a algunas viviendas" })).toHaveFocus());

    await userEvent.click(screen.getByRole("radio", { name: "Comunicado" }));
    const file = new File(["x"], "acta.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText("Agregar imagen o PDF"), file);
    await userEvent.click(screen.getByRole("button", { name: "Quitar el PDF" }));
    await waitFor(() => expect(screen.getByLabelText("Agregar imagen o PDF")).toHaveFocus());
  });

  it("otra frase reemplaza el detalle de la anterior, pero nunca uno escrito a mano", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Luz" }));
    await userEvent.click(screen.getByRole("button", { name: "Agua" }));
    expect(detail()).toHaveValue("Pasa casa por casa.");
    fireEvent.change(detail(), { target: { value: "Vienen a las 10." } });
    await userEvent.click(screen.getByRole("button", { name: "Luz" }));
    expect(title()).toHaveValue("Vienen a medir la luz");
    expect(detail()).toHaveValue("Vienen a las 10.");
  });

  it("cortes marca el aviso al celular y de noche advierte; lo demás, no", async () => {
    setup({ night: true });
    const checkbox = screen.getByRole("checkbox", { name: /Avisar también al celular/ });
    expect(checkbox).not.toBeChecked();
    expect(screen.queryByText(/Es de noche/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Cortes y seguridad" }));
    expect(checkbox).toBeChecked();
    expect(screen.getByText(/Es de noche/)).toBeInTheDocument();
  });

  it("sin notificaciones del celular en el condominio, no ofrece la casilla", () => {
    setup({ canPush: false });
    expect(screen.queryByRole("checkbox", { name: /celular/ })).not.toBeInTheDocument();
  });

  it("lo perdido no pide fecha y recuerda tapar los datos de un documento", async () => {
    setup();
    await userEvent.click(screen.getByRole("radio", { name: "Perdido o encontrado" }));
    expect(screen.queryByLabelText("Día")).not.toBeInTheDocument();
    expect(screen.getByText(/Tapa el nombre completo/)).toBeInTheDocument();
    expect(screen.getByLabelText("Se muestra hasta")).toHaveAttribute("data-value", "2026-12-21");
  });

  it("solo para algunas viviendas exige elegir al menos una", async () => {
    const props = setup();
    await userEvent.type(title(), "Trabajos frente a tu casa");
    await userEvent.click(screen.getByText("A quién y hasta cuándo"));
    await userEvent.click(screen.getByRole("radio", { name: "Solo a algunas viviendas" }));
    await publish();
    expect(screen.getByText("Elige al menos una vivienda.")).toBeInTheDocument();
    expect(props.startAction).not.toHaveBeenCalled();

    await userEvent.type(screen.getByRole("combobox", { name: "Agregar una vivienda" }), "2");
    await userEvent.click(screen.getByRole("option", { name: "Casa 2" }));
    expect(
      within(screen.getByRole("list", { name: "Viviendas elegidas" })).getByRole("button", { name: "Quitar Casa 2" }),
    ).toBeInTheDocument();
    await publish();
    await waitFor(() => expect(props.startAction).toHaveBeenCalledWith(expect.objectContaining({ unitIds: ["u2"] })));
  });

  it("rechaza un documento muy pesado antes de subirlo", async () => {
    setup();
    await userEvent.click(screen.getByRole("radio", { name: "Comunicado" }));
    const file = new File(["x".repeat(2000)], "acta.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText("Agregar imagen o PDF"), file);
    expect(screen.getByText(/El PDF pesa/)).toBeInTheDocument();
    expect(screen.queryByText("acta.pdf")).not.toBeInTheDocument();
  });

  it("un comunicado lleva imágenes y un PDF desde el mismo botón", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("radio", { name: "Comunicado" }));
    await userEvent.type(title(), "Asamblea");
    await userEvent.upload(screen.getByLabelText("Agregar imagen o PDF"), [
      new File(["x"], "afiche.jpg", { type: "image/jpeg" }),
      new File(["x"], "acta.pdf", { type: "application/pdf" }),
    ]);
    expect(screen.getByRole("img", { name: "Foto 1" })).toBeInTheDocument();
    expect(screen.getByText("acta.pdf")).toBeInTheDocument();
    // * Con el PDF puesto, el botón queda solo para imágenes.
    expect(screen.getByLabelText("Agregar imágenes")).toBeInTheDocument();
    await publish();
    await waitFor(() => expect(props.publishAction).toHaveBeenCalled());
    expect(props.uploadAction).toHaveBeenCalledOnce();
    expect(props.documentAction).toHaveBeenCalledOnce();
  });

  it("si una foto falla, descarta el borrador y lo dice", async () => {
    const props = setup({
      uploadAction: vi.fn(async (): Promise<AnnouncementFormState> => ({ status: "error", message: "La foto falló." })),
    });
    await userEvent.type(title(), "Corte");
    await userEvent.upload(screen.getByLabelText("Agregar fotos"), new File(["x"], "a.jpg", { type: "image/jpeg" }));
    await publish();
    expect(await screen.findByRole("alert")).toHaveTextContent("La foto falló.");
    expect(props.discardAction).toHaveBeenCalledWith("a1");
    expect(props.publishAction).not.toHaveBeenCalled();
  });
});
