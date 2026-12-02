import { describe, expect, it } from "vitest";
import { escapeHtml, reservationCancelledByStaffEmail } from "./notifications";

const data = {
  communityName: "Condominio de prueba",
  residentName: "Ana Demo",
  spotLabel: "Estacionamiento 7",
  rangeLabel: "Mañana, 10:00 – 12:00",
  cancelledBy: "Conserjería",
  url: "https://ejemplo.invalid/estacionamientos",
};

describe("reservationCancelledByStaffEmail", () => {
  it("dice qué reserva se canceló, quién lo hizo y dónde volver a reservar", () => {
    const email = reservationCancelledByStaffEmail(data);
    expect(email.subject).toBe("Se canceló tu reserva del Estacionamiento 7");
    expect(email.text).toContain("Hola Ana:");
    expect(email.text).toContain(
      "Conserjería de Condominio de prueba canceló tu reserva del Estacionamiento 7 (Mañana, 10:00 – 12:00).",
    );
    expect(email.text).toContain(data.url);
    expect(email.text).not.toContain("Motivo");
  });

  it("incluye el motivo, escapado en el HTML", () => {
    const email = reservationCancelledByStaffEmail({ ...data, reason: "La visita avisó que <no> viene" });
    expect(email.text).toContain("Motivo: La visita avisó que <no> viene");
    expect(email.html).toContain("La visita avisó que &lt;no&gt; viene");
    expect(email.html).not.toContain("<no>");
  });
});

describe("escapeHtml", () => {
  it("escapa los caracteres especiales", () => {
    expect(escapeHtml(`<a href="x">O'Higgins & co</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;O&#39;Higgins &amp; co&lt;/a&gt;",
    );
  });
});
