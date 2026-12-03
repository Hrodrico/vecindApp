import { describe, expect, it } from "vitest";
import { findMrzLines, idCardFromMrz, idCardFromQr, sameIdCard, type OcrLine } from "./id-card";

/** Dígito de control de la MRZ (pesos 7, 3, 1; letras A=10…; "<" = 0). */
function checkDigit(value: string): string {
  const weights = [7, 3, 1];
  const sum = [...value].reduce((total, char, i) => {
    const n = char === "<" ? 0 : /\d/.test(char) ? Number(char) : char.charCodeAt(0) - 55;
    return total + n * weights[i % 3];
  }, 0);
  return String(sum % 10);
}

/** MRZ de una cédula ficticia (RUN 12.345.678-5), con todos sus dígitos de control correctos. */
function fakeMrz(): [string, string, string] {
  const document = "A12345678";
  const optional1 = "S12<<<<<<<<<<<<";
  const line1 = `INCHL${document}${checkDigit(document)}${optional1}`;
  const birth = "800101";
  const expiry = "301231";
  const optional2 = "12345678<5<";
  const start2 = `${birth}${checkDigit(birth)}F${expiry}${checkDigit(expiry)}CHL${optional2}`;
  const composite = checkDigit(
    `${line1.slice(5, 30)}${start2.slice(0, 7)}${start2.slice(8, 15)}${start2.slice(18, 29)}`,
  );
  return [line1, `${start2}${composite}`, "PEREZ<SOTO<<ANA<MARIA<<<<<<<<<"];
}

/** Simula el OCR: cada carácter a 20 px del anterior, desde `x`. */
const ocr = (text: string, x = 100): OcrLine => [...text].map((char, i) => ({ char, x: x + i * 20 }));

describe("idCardFromQr", () => {
  it("lee el RUT del enlace del Registro Civil", () => {
    expect(
      idCardFromQr("https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&serial=123&mrz=456"),
    ).toEqual({ rut: "12345678-5" });
  });

  it("ignora un QR que no es de una cédula o con un RUT inválido", () => {
    expect(idCardFromQr("https://example.com/otro")).toBeNull();
    expect(idCardFromQr("hola")).toBeNull();
    expect(idCardFromQr("https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-9")).toBeNull();
  });
});

describe("idCardFromMrz", () => {
  const [line1, line2, line3] = fakeMrz();
  const expected = { rut: "12345678-5", firstName: "Ana Maria", lastName: "Perez Soto" };

  it("lee RUT y nombre de una MRZ limpia", () => {
    expect(idCardFromMrz([ocr(line1), ocr(line2), ocr(line3)])).toEqual(expected);
  });

  it("ignora la profesión de arriba y el ruido a la izquierda y al final de las líneas", () => {
    const lines = [
      ocr("INGDEEJECENINFORMATICA", 100),
      ocr(`${line1.slice(0, 18)}<<<<L<LLLKL<K`),
      ocr(line2),
      // * Una letra del borde de la tarjeta antes de la línea 3 y basura después del relleno.
      [{ char: "S", x: 70 }, ...ocr(`${line3.slice(0, 23)}L`)],
    ];
    expect(findMrzLines(lines)).toEqual([line1, line2, line3]);
    expect(idCardFromMrz(lines)).toEqual(expected);
  });

  it("corrige una letra leída como número si así calza el dígito de control", () => {
    const misread = line1.replace("S12", "512");
    expect(idCardFromMrz([ocr(misread), ocr(line2), ocr(line3)])).toEqual(expected);
  });

  it("descarta una lectura con un dígito mal leído en la línea 2", () => {
    const misread = line2.replace("800101", "800107");
    expect(idCardFromMrz([ocr(line1), ocr(misread), ocr(line3)])).toBeNull();
  });

  it("no encuentra nada en el anverso o sin las 3 líneas", () => {
    expect(idCardFromMrz([ocr("REPUBLICA DE CHILE"), ocr("CEDULA DE IDENTIDAD")])).toBeNull();
    expect(idCardFromMrz([ocr(line1), ocr(line2)])).toBeNull();
  });
});

describe("sameIdCard", () => {
  const card = { rut: "12345678-5", firstName: "Ana", lastName: "Perez" };

  it("acepta dos lecturas iguales y rechaza una distinta o vacía", () => {
    expect(sameIdCard(card, { ...card })).toBe(true);
    expect(sameIdCard(card, { ...card, lastName: "Peres" })).toBe(false);
    expect(sameIdCard(null, card)).toBe(false);
  });
});
