import { describe, expect, it } from "vitest";
import { isPushEndpoint, parsePushDevice, pushKinds, pushText } from "./push";

const plain = { letter: false, named: false };

describe("pushText", () => {
  it("dice qué pasó sin el detalle y distingue una carta o una a nombre de otro", () => {
    expect(pushText("parcel-arrived", plain, "concierge")?.title).toBe("Llegó una encomienda para ti");
    expect(pushText("parcel-arrived", { letter: true, named: true }, "concierge")?.title).toBe(
      "Llegó correspondencia a tu casa",
    );
    expect(pushText("frequent-arrived", plain, "concierge")).toEqual({
      title: "Llegó una visita frecuente",
      body: "Ábrelo para ver quién es",
    });
  });

  it("nombra al personal como lo eligió el condominio", () => {
    expect(pushText("parcel-refused", plain, "concierge")?.title).toContain("La conserjería");
    expect(pushText("parcel-refused", plain, "guard")?.title).not.toContain("conserjería");
  });

  it("los demás avisos de la campana no llegan al celular", () => {
    expect(pushText("wall-post", plain, "concierge")).toBeNull();
    expect(pushText("toString", plain, "concierge")).toBeNull();
  });

  it("cada título cabe en una línea de la pantalla bloqueada", () => {
    for (const kind of pushKinds)
      for (const letter of [true, false])
        expect(pushText(kind, { letter, named: true }, "concierge")!.title.length).toBeLessThanOrEqual(50);
  });
});

describe("parsePushDevice", () => {
  const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
  const keys = { p256dh: "BNcR_x-9", auth: "tBHI_w==" };

  it("acepta lo que entrega el navegador", () => {
    expect(parsePushDevice({ endpoint, expirationTime: null, keys })).toEqual({ endpoint, ...keys });
  });

  it("rechaza datos incompletos o con otra forma", () => {
    for (const value of [null, "texto", {}, { endpoint }, { endpoint, keys: { p256dh: "a b", auth: "x" } }])
      expect(parsePushDevice(value)).toBeNull();
  });

  it("solo acepta los servicios de avisos conocidos", () => {
    expect(isPushEndpoint("https://web.push.apple.com/Qabc")).toBe(true);
    for (const url of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://fcm.googleapis.com@interno.invalid/x",
      "https://push.apple.com.interno.invalid/x",
      "https://127.0.0.1/x",
      "no es una dirección",
    ])
      expect(isPushEndpoint(url)).toBe(false);
  });
});
