import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SharePhotoButton } from "./SharePhotoButton";

const setNavigator = (props: object) => Object.assign(navigator, props);

describe("SharePhotoButton", () => {
  afterEach(() => {
    setNavigator({ canShare: undefined, share: undefined });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("no aparece si el equipo no puede compartir archivos", () => {
    render(<SharePhotoButton src="/foto" message="Hola" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("comparte la foto en JPEG con el mensaje", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNavigator({ canShare: () => true, share });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["webp"]) }));
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 10, height: 10, close: () => {} }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob(["jpeg"])));

    render(<SharePhotoButton src="/foto" message="Hola Ana" />);
    await userEvent.click(screen.getByRole("button", { name: "Enviar con foto" }));
    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    const { files, text } = share.mock.calls[0][0] as { files: File[]; text: string };
    expect(text).toBe("Hola Ana");
    expect(files[0].type).toBe("image/jpeg");
  });
});
