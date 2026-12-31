import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMark, passFileName } from "./pass-qr";

describe("passFileName", () => {
  it("lleva la fecha y la hora con segundos, siempre con dos dígitos", () => {
    expect(passFileName(new Date(2026, 11, 14, 11, 39, 5))).toBe("qr-de-visita-20261214113905.png");
    expect(passFileName(new Date(2027, 0, 2, 3, 4, 6))).toBe("qr-de-visita-20270102030406.png");
  });
});

describe("loadMark", () => {
  const logo = { src: "/logos/simbolo.png", color: "#0B4A58" };
  const imageThat = (decode: () => Promise<void>) =>
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        decode = decode;
      },
    );
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("entrega el símbolo cargado", async () => {
    imageThat(async () => {});
    expect(await loadMark(logo)).toMatchObject({ src: logo.src });
  });

  it("si no carga, sigue sin él", async () => {
    imageThat(() => Promise.reject(new Error("sin red")));
    expect(await loadMark(logo)).toBeUndefined();
  });

  it("si tarda, no deja esperando a quien envía el QR", async () => {
    vi.useFakeTimers();
    imageThat(() => new Promise(() => {}));
    const mark = loadMark(logo);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await mark).toBeUndefined();
  });
});
