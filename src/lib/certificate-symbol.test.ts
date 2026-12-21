import * as upngModule from "@pdf-lib/upng";
import { describe, expect, it } from "vitest";
import { tintPng } from "./certificate-symbol";

const UPNG = (upngModule as unknown as { default?: typeof upngModule }).default ?? upngModule;

describe("tintPng", () => {
  it("pinta el símbolo blanco del color pedido y conserva su transparencia", () => {
    // * Dos píxeles blancos: uno opaco y uno transparente.
    const white = new Uint8Array([255, 255, 255, 255, 255, 255, 255, 0]);
    const png = new Uint8Array(UPNG.encode([white.buffer], 2, 1, 0));
    const tinted = tintPng(png, "#0B4A58");
    expect(tinted).toMatchObject({ width: 2, height: 1 });
    const [frame] = UPNG.toRGBA8(UPNG.decode(new Uint8Array(Buffer.from(tinted.pngBase64, "base64")).buffer));
    expect([...new Uint8Array(frame)]).toEqual([0x0b, 0x4a, 0x58, 255, 0x0b, 0x4a, 0x58, 0]);
  });
});
