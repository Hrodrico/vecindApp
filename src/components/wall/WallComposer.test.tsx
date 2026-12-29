import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WallRules } from "@/types/site";
import { WallComposer } from "./WallComposer";
import type { FormState } from "./types";
import { CloseOnSuccess } from "@/components/ui/CloseOnSuccess";
import { notify } from "@/components/ui/notify";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

// * jsdom no tiene canvas: la compresión se prueba aparte (lib/image-compress.test.ts).
vi.mock("@/lib/image-compress", () => ({
  compressPhoto: vi.fn(async () => ({
    main: { blob: new Blob(["webp"], { type: "image/webp" }), width: 800, height: 600 },
    thumb: { blob: new Blob(["mini"], { type: "image/webp" }), width: 480, height: 360 },
    encoder: "canvas",
    where: "worker",
    ms: 1,
  })),
  appendPhoto: (form: FormData, photo: { main: { blob: Blob }; thumb: { blob: Blob } }) => {
    form.set("photo", photo.main.blob);
    form.set("thumb", photo.thumb.blob);
  },
}));

const rules: WallRules = {
  maxPhotosPerPost: 2,
  maxPhotoDimension: 1600,
  maxPhotoBytes: 500_000,
  photoQuality: 0.8,
  thumbDimension: 480,
  thumbMaxBytes: 60_000,
  excerptLength: 120,
};
const photo = (name: string) => new File(["x"], name, { type: "image/jpeg" });

function setup(overrides: Partial<Parameters<typeof WallComposer>[0]> = {}, onClose = () => {}) {
  const props = {
    tags: [{ value: "t1", label: "Navidad" }],
    rules,
    maxTitle: 120,
    maxBody: 4000,
    startAction: vi.fn(async (): Promise<FormState & { postId?: string }> => ({
      status: "success",
      message: "",
      postId: "p1",
    })),
    uploadAction: vi.fn(async (): Promise<FormState> => ({ status: "success", message: "" })),
    publishAction: vi.fn(async (): Promise<FormState> => ({ status: "success", message: "Publicado en el muro." })),
    discardAction: vi.fn(async () => {}),
    ...overrides,
  };
  render(
    <CloseOnSuccess onClose={onClose}>
      <WallComposer {...props} />
    </CloseOnSuccess>,
  );
  return props;
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`);
  URL.revokeObjectURL = vi.fn();
});

describe("WallComposer", () => {
  it("no deja elegir más fotos que el máximo", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Agregar fotos"), {
      target: { files: [photo("a.jpg"), photo("b.jpg"), photo("c.jpg")] },
    });
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(screen.getByRole("alert")).toHaveTextContent("hasta 2 fotos");
    expect(screen.queryByLabelText("Agregar fotos")).not.toBeInTheDocument();
  });

  it("crea el borrador, sube cada foto comprimida y publica", async () => {
    const props = setup();
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Adornos" } });
    fireEvent.change(screen.getByLabelText(/Etiqueta/), { target: { value: "t1" } });
    fireEvent.change(screen.getByLabelText("Agregar fotos"), { target: { files: [photo("a.jpg"), photo("b.jpg")] } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar" }));

    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Publicado en el muro."));
    expect(props.startAction).toHaveBeenCalledWith({
      title: "Adornos",
      body: "",
      tagId: "t1",
      photoCount: 2,
      notify: true,
    });
    expect(props.uploadAction).toHaveBeenCalledTimes(2);
    expect(vi.mocked(props.uploadAction).mock.calls[1]?.[0].get("sortOrder")).toBe("1");
    expect(props.publishAction).toHaveBeenCalledWith("p1");
    expect(screen.getByLabelText("Título")).toHaveValue("");
  });

  it("al publicar cierra su panel; con un error lo deja abierto", async () => {
    const onClose = vi.fn();
    const publishAction = vi.fn(async (): Promise<FormState> => ({ status: "error", message: "No se pudo publicar." }));
    setup({ publishAction }, onClose);
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Adornos" } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("No se pudo publicar."));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Título")).toHaveValue("Adornos");

    publishAction.mockResolvedValue({ status: "success", message: "Publicado en el muro." });
    fireEvent.click(screen.getByRole("button", { name: "Publicar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("si una foto falla, descarta el borrador y avisa", async () => {
    const props = setup({
      uploadAction: vi.fn(async (): Promise<FormState> => ({
        status: "error",
        message: "La foto pesa más de 500 KB.",
      })),
    });
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Adornos" } });
    fireEvent.change(screen.getByLabelText("Agregar fotos"), { target: { files: [photo("a.jpg")] } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("La foto pesa más de 500 KB."));
    expect(props.discardAction).toHaveBeenCalledWith("p1");
    expect(props.publishAction).not.toHaveBeenCalled();
  });
});
