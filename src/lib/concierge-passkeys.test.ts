import { describe, expect, it } from "vitest";
import {
  authenticationOptions,
  conciergePasskeyHref,
  isPasskeyRequestId,
  registrationOptions,
  relyingParty,
  verifyAuthentication,
} from "./concierge-passkeys";
import type { ConciergePasskeyRequest } from "@/types/content";

const request: ConciergePasskeyRequest = {
  id: "00000000-0000-4000-8000-000000000001",
  purpose: "register",
  challenge: Buffer.from("desafio-de-prueba-de-32-bytes!!!").toString("base64url"),
  conciergeId: "c1",
  firstName: "Ana",
  name: "Ana Soto",
  status: "pending",
  credential: null,
};

describe("relyingParty", () => {
  it("toma el dominio de la petición, sin el puerto, y el origen completo", () => {
    expect(relyingParty("app.example.cl", "https", "SH IV")).toEqual({
      id: "app.example.cl",
      origin: "https://app.example.cl",
      name: "SH IV",
    });
    expect(relyingParty("localhost:3100", null, "x")).toMatchObject({
      id: "localhost",
      origin: "http://localhost:3100",
    });
  });

  it("con varios proxies, el primero; sin protocolo, https fuera de localhost", () => {
    expect(relyingParty("a.example.cl, b.internal", "https, http", "x").origin).toBe("https://a.example.cl");
    expect(relyingParty("a.example.cl", null, "x").origin).toBe("https://a.example.cl");
  });
});

describe("opciones de la ceremonia", () => {
  const rp = relyingParty("localhost:3000", "http", "SH IV");

  it("el registro usa el desafío del QR y la huella del propio celular", async () => {
    const options = await registrationOptions(request, rp);
    expect(options.challenge).toBe(request.challenge);
    expect(options.rp).toEqual({ id: "localhost", name: "SH IV" });
    expect(options.authenticatorSelection).toMatchObject({
      authenticatorAttachment: "platform",
      userVerification: "required",
    });
    expect(options.excludeCredentials).toEqual([]);
  });

  it("para identificarse acepta solo la huella registrada", async () => {
    const options = await authenticationOptions(
      {
        ...request,
        purpose: "verify",
        credential: { id: "cred-1", publicKey: "x", signCount: 0, transports: ["internal"] },
      },
      rp,
    );
    expect(options.challenge).toBe(request.challenge);
    expect(options.allowCredentials).toEqual([{ id: "cred-1", type: "public-key", transports: ["internal"] }]);
    expect(options.userVerification).toBe("required");
  });

  it("rechaza una huella que no es la registrada sin verificar la firma", async () => {
    const result = await verifyAuthentication(
      { ...request, purpose: "verify", credential: { id: "cred-1", publicKey: "x", signCount: 0, transports: [] } },
      { id: "otra", rawId: "otra", type: "public-key", clientExtensionResults: {}, response: {} as never },
      rp,
    );
    expect(result).toEqual({ ok: false, message: "Esa huella no es la registrada. Usa tu PIN o pide que la quiten." });
  });
});

describe("enlace del QR", () => {
  it("lleva el id de la solicitud y solo acepta uuid", () => {
    expect(conciergePasskeyHref(request.id)).toBe(`/huella/${request.id}`);
    expect(isPasskeyRequestId(request.id)).toBe(true);
    expect(isPasskeyRequestId("../admin")).toBe(false);
    expect(isPasskeyRequestId(undefined)).toBe(false);
  });
});
