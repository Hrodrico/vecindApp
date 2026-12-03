import { describe, expect, it } from "vitest";
import {
  documentSchema,
  nameInput,
  optionalEmailSchema,
  optionalMobileSchema,
  plateSchema,
  requiredText,
  rutSchema,
} from "./form-schemas";

describe("campos de formulario compartidos", () => {
  it("valida el RUT y lo deja normalizado", () => {
    expect(rutSchema.safeParse("12.345.678-5")).toMatchObject({ success: true, data: "12345678-5" });
    expect(rutSchema.safeParse("12.345.678-9").success).toBe(false);
  });

  it("valida la patente chilena o, si se marca, la extranjera", () => {
    expect(plateSchema(false).safeParse("bbcc-12")).toMatchObject({ success: true, data: "BBCC12" });
    expect(plateSchema(false).safeParse("AB123CD").success).toBe(false);
    expect(plateSchema(true).safeParse("AB123CD")).toMatchObject({ success: true, data: "AB123CD" });
  });

  it("un texto obligatorio no acepta solo espacios", () => {
    expect(requiredText("nombre").safeParse("  ").success).toBe(false);
    expect(requiredText("nombre").safeParse(" Ana ")).toMatchObject({ success: true, data: "Ana" });
  });

  it("correo y celular opcionales: vacío es undefined; si vienen, normalizados o error", () => {
    expect(optionalEmailSchema.safeParse("")).toMatchObject({ success: true, data: undefined });
    expect(optionalEmailSchema.safeParse(" Ana@Demo.Invalid ")).toMatchObject({
      success: true,
      data: "ana@demo.invalid",
    });
    expect(optionalEmailSchema.safeParse("ana@").success).toBe(false);
    expect(optionalMobileSchema.safeParse("")).toMatchObject({ success: true, data: undefined });
    expect(optionalMobileSchema.safeParse("912345678")).toMatchObject({ success: true, data: "+56 9 1234 5678" });
    expect(optionalMobileSchema.safeParse("1234").success).toBe(false);
  });
});

describe("documentSchema (RUT o documento extranjero)", () => {
  it("con la casilla de extranjero, guarda el pasaporte normalizado", () => {
    expect(documentSchema(true, true).safeParse("aab 123.456")).toMatchObject({
      success: true,
      data: { foreignId: "AAB123456" },
    });
    expect(documentSchema(true, true).safeParse("ab").success).toBe(false);
  });

  it("sin la casilla, exige un RUT válido", () => {
    expect(documentSchema(false, true).safeParse("12.345.678-5")).toMatchObject({
      success: true,
      data: { rut: "12345678-5" },
    });
    expect(documentSchema(false, true).safeParse("AAB123456").success).toBe(false);
  });

  it("obligatorio en visitas; opcional en vecinos", () => {
    expect(documentSchema(false, true).safeParse("").success).toBe(false);
    expect(documentSchema(true, false).safeParse("")).toMatchObject({ success: true, data: {} });
  });
});

describe("nameInput", () => {
  it("quita números y signos, deja letras, espacios, apóstrofo y guion", () => {
    expect(nameInput("Juan2 Pérez!")).toBe("Juan Pérez");
    expect(nameInput("O'Higgins Peña-Soto")).toBe("O'Higgins Peña-Soto");
  });
});
