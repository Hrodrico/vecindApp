import { describe, expect, it } from "vitest";
import {
  base64urlToBuffer,
  bufferToBase64url,
  creationOptionsFromJSON,
  isCredentialJSON,
  passkeyErrorMessage,
  requestOptionsFromJSON,
} from "./webauthn";

const bytes = (buffer: ArrayBuffer | BufferSource | undefined) => [...new Uint8Array(buffer as ArrayBuffer)];

describe("base64url", () => {
  it("ida y vuelta sin relleno ni + o /", () => {
    const original = new Uint8Array([251, 255, 0, 1, 62, 63]);
    const encoded = bufferToBase64url(original.buffer);
    expect(encoded).toBe("-_8AAT4_");
    expect(bytes(base64urlToBuffer(encoded))).toEqual([...original]);
  });

  it("acepta una vista de un buffer más grande", () => {
    const view = new Uint8Array([9, 1, 2, 9]).subarray(1, 3);
    expect(bufferToBase64url(view)).toBe("AQI");
  });
});

describe("opciones de Supabase → navegador", () => {
  it("registro: el desafío, el usuario y las excluidas pasan a binario", () => {
    const options = creationOptionsFromJSON({
      challenge: "AQID",
      rp: { id: "localhost", name: "Comunitara" },
      user: { id: "BAU", name: "vecina@demo.invalid", displayName: "Vecina" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      excludeCredentials: [{ type: "public-key", id: "Bgc" }],
    });
    expect(bytes(options.challenge)).toEqual([1, 2, 3]);
    expect(bytes(options.user.id)).toEqual([4, 5]);
    expect(options.user.name).toBe("vecina@demo.invalid");
    expect(bytes(options.excludeCredentials?.[0].id)).toEqual([6, 7]);
    expect(options.rp.id).toBe("localhost");
  });

  it("ingreso: sin lista de permitidas (passkey que el navegador ofrece)", () => {
    const options = requestOptionsFromJSON({ challenge: "AQID", rpId: "localhost", userVerification: "preferred" });
    expect(bytes(options.challenge)).toEqual([1, 2, 3]);
    expect(options.allowCredentials).toBeUndefined();
    expect(options.rpId).toBe("localhost");
  });
});

describe("isCredentialJSON", () => {
  it("exige id, tipo public-key y respuesta", () => {
    expect(isCredentialJSON({ id: "x", type: "public-key", response: {} })).toBe(true);
    expect(isCredentialJSON({ id: "x", type: "password", response: {} })).toBe(false);
    expect(isCredentialJSON({ type: "public-key", response: {} })).toBe(false);
    expect(isCredentialJSON("x")).toBe(false);
  });
});

describe("passkeyErrorMessage", () => {
  it("cancelar no es un error grave", () => {
    expect(passkeyErrorMessage(new DOMException("", "NotAllowedError"), "sign-in")).toBe(
      "Se canceló el ingreso con passkey.",
    );
    expect(passkeyErrorMessage(new DOMException("", "InvalidStateError"), "register")).toMatch(/ya tiene una passkey/);
    expect(passkeyErrorMessage(new Error("x"), "register")).toMatch(/No pudimos registrar/);
  });
});
