import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { qrGrid } from "./qr";

const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
/** Lo que lleva cada QR de la app. */
const contents = {
  "pase de visita": `acceso-previo:${id}`,
  "huella del conserje": `https://comunidad.example.com/huella/${id}`,
  "cartel de privacidad": "https://comunidad.example.com/privacidad",
  "certificado de residencia": "https://comunidad.example.com/certificado/0123456789abcdef0123456789abcdef",
  "app de códigos":
    "otpauth://totp/Comunidad%20Demo:nombre.apellido@example.com?algorithm=SHA1&digits=6&issuer=Comunidad%20Demo&period=30&secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
};

/** El QR en píxeles, como lo ve la cámara: el cuadro del logo, oscuro, y el símbolo, blanco. */
function read({ modules, logo }: ReturnType<typeof qrGrid>): string | undefined {
  const scale = 6;
  const margin = 4;
  const side = (modules.length + margin * 2) * scale;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  const within = (square: { start: number; size: number }, x: number, y: number) =>
    [x, y].every((value) => value >= square.start && value < square.start + square.size);
  for (let py = 0; py < side; py++)
    for (let px = 0; px < side; px++) {
      const [x, y] = [px, py].map((value) => value / scale - margin);
      const dark = logo && within(logo.box, x, y) ? !within(logo.mark, x, y) : modules[Math.floor(y)]?.[Math.floor(x)];
      if (dark) pixels.fill(0, (py * side + px) * 4, (py * side + px) * 4 + 3);
    }
  return jsQR(pixels, side, side)?.data;
}

describe("qrGrid", () => {
  it.each(Object.entries(contents))("con el logo al centro, un lector lee el QR de: %s", (_, text) => {
    expect(read(qrGrid(text, true))).toBe(text);
  });

  it("el logo va centrado sobre cuadros vacíos y tapa menos del 7 % del código", () => {
    for (const text of Object.values(contents)) {
      const { modules, logo } = qrGrid(text, true);
      const { start, size } = logo!.box;
      expect(start * 2 + size).toBe(modules.length);
      for (let i = Math.floor(start); i < start + size; i++)
        expect(modules[i].slice(Math.floor(start), Math.ceil(start + size))).not.toContain(true);
      expect((size + 1) ** 2 / modules.length ** 2).toBeLessThan(0.07);
    }
  });

  it("sin logo no deja hueco", () => {
    const grid = qrGrid(contents["pase de visita"]);
    expect(grid.logo).toBeUndefined();
    expect(read(grid)).toBe(contents["pase de visita"]);
  });
});
