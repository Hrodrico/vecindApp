import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  contactChangeEmail,
  frequentVisitorEmail,
  parcelEmail,
  maintenanceEmail,
  reservationCancelledByStaffEmail,
  residenceCertificateEmail,
  secureLoginResetEmail,
} from "./notifications";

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

describe("maintenanceEmail", () => {
  const base = {
    communityName: "Condominio Demo",
    requestTitle: "Luminaria <rota>",
    url: "https://example.com/mantencion/1",
  };

  it("avisa el cambio de estado con la nota", () => {
    const email = maintenanceEmail({
      ...base,
      kind: "status",
      statusLabel: "Resuelta",
      note: "Se cambió la ampolleta",
    });
    expect(email.subject).toBe("Tu solicitud de mantención quedó resuelta");
    expect(email.text).toContain("Se cambió la ampolleta");
    expect(email.text).toContain(base.url);
    expect(email.html).toContain("Luminaria &lt;rota&gt;");
    expect(email.html).not.toContain("<rota>");
  });

  it("avisa una respuesta y una urgente", () => {
    expect(maintenanceEmail({ ...base, kind: "reply", message: "Vamos el lunes" }).text).toContain("Vamos el lunes");
    const urgent = maintenanceEmail({ ...base, kind: "urgent", placeLabel: "Espacio común" });
    expect(urgent.subject).toBe("Mantención urgente: Luminaria <rota>");
    expect(urgent.text).toContain("Espacio común");
  });
});

describe("residenceCertificateEmail", () => {
  it("lleva el texto armado, con la casa en el asunto y sin HTML del vecino", () => {
    const body = "Estimada administración:\n\n- Ana <Demo>, RUT 12.345.678-5\n- Beto Demo, sin RUT registrado";
    const email = residenceCertificateEmail({ communityName: "Condominio Demo", unitLabel: "Casa 7", body });
    expect(email.subject).toBe("Solicitud de certificado de residencia · Casa 7");
    expect(email.text).toContain(body);
    expect(email.html).toContain("Ana &lt;Demo&gt;, RUT 12.345.678-5<br />- Beto Demo");
  });
});

describe("frequentVisitorEmail", () => {
  const base = {
    communityName: "Condominio de prueba",
    url: "https://ejemplo.invalid/administracion/visitas-frecuentes",
  };

  it("avisa a la administración lo que pide la vivienda, con enlace para revisarlo", () => {
    const email = frequentVisitorEmail({
      ...base,
      kind: "requested",
      unitLabel: "Casa 14",
      visitorName: "Ana <Pérez>",
    });
    expect(email.subject).toBe("Casa 14 pide una visita frecuente");
    expect(email.text).toContain(base.url);
    expect(email.html).toContain("Ana &lt;Pérez&gt;");
  });

  it("responde a quien la pidió con el resultado y la nota", () => {
    const email = frequentVisitorEmail({
      ...base,
      kind: "reviewed",
      residentName: "Luis Soto",
      visitorName: "Ana Pérez",
      approved: false,
      note: "Falta el RUT completo",
    });
    expect(email.subject).toBe("Visita frecuente rechazada: Ana Pérez");
    expect(email.text).toContain("Hola Luis:");
    expect(email.text).toContain("Nota: Falta el RUT completo");
  });
});

describe("contactChangeEmail", () => {
  const base = { communityName: "Condominio de prueba", personName: "Ana Demo", unitLabel: "Casa 14" };

  it("avisa el celular nuevo con la vivienda", () => {
    const email = contactChangeEmail({ ...base, kind: "phone", phone: "9 1234 5678" });
    expect(email.subject).toBe("Casa 14 cambió su celular");
    expect(email.text).toContain("Ana Demo (Casa 14) cambió su celular a 9 1234 5678.");
    expect(email.html).toContain("<strong>9 1234 5678</strong>");
  });

  it("avisa la patente agregada o quitada", () => {
    expect(contactChangeEmail({ ...base, kind: "plate-added", plate: "DDFF-34" }).subject).toBe(
      "Casa 14 agregó la patente DDFF-34",
    );
    expect(contactChangeEmail({ ...base, kind: "plate-removed", plate: "BBCC-12" }).text).toContain(
      "quitó la patente BBCC-12.",
    );
  });

  it("sin vivienda (personal) usa el nombre", () => {
    const email = contactChangeEmail({ ...base, unitLabel: undefined, kind: "phone", phone: "9 1234 5678" });
    expect(email.subject).toBe("Ana Demo cambió su celular");
  });

  it("escapa el HTML de lo que escribió la persona", () => {
    const email = contactChangeEmail({ ...base, personName: "<b>Ana</b>", kind: "phone", phone: "9 1234 5678" });
    expect(email.html).not.toContain("<b>Ana</b>");
  });
});

describe("secureLoginResetEmail", () => {
  it("dice qué se borró y cómo volver a entrar, con el enlace a Mi Perfil", () => {
    const email = secureLoginResetEmail({
      communityName: "Condominio Demo",
      personName: "Ana <Pérez>",
      removed: "app de códigos y 1 passkey",
      url: "https://demo.invalid/perfil",
    });
    expect(email.subject).toBe("Restablecimos tu ingreso seguro");
    expect(email.text).toContain("se borraron tu app de códigos y 1 passkey");
    expect(email.text).toContain("código que te llega al correo");
    expect(email.text).toContain("https://demo.invalid/perfil");
    expect(email.html).toContain("Ana &lt;Pérez&gt;");
  });
});

describe("parcelEmail", () => {
  const base = {
    communityName: "Condominio",
    residentName: "Ana Soto",
    packages: "2 paquetes de Tienda",
    letter: false,
    url: "https://app.example.com/encomiendas",
  };

  it("avisa la llegada con los paquetes y el enlace", () => {
    const email = parcelEmail({ ...base, kind: "arrived", refrigerated: true });
    expect(email.subject).toBe("Llegó una encomienda para ti");
    expect(email.text).toContain("2 paquetes de Tienda");
    expect(email.text).toContain("refrigerada");
    expect(email.text).toContain(base.url);
  });

  it("dice quién la retiró y escapa lo escrito por personas", () => {
    const email = parcelEmail({ ...base, kind: "picked-up", pickedUpBy: "Karla", recipientName: "<b>Rosa</b>" });
    expect(email.subject).toBe("Karla retiró la encomienda de <b>Rosa</b>");
    expect(email.html).not.toContain("<b>Rosa</b>");
  });

  it("una carta certificada avisa de sus plazos, y una rechazada dice que fue a pedido", () => {
    const letter = parcelEmail({ ...base, letter: true, kind: "arrived", refrigerated: false });
    expect(letter.subject).toBe("Llegó una carta certificada para ti");
    expect(letter.text).toContain("Puede tener plazos");
    const refused = parcelEmail({ ...base, kind: "refused", note: "Pedido 1234", term: "guard" });
    expect(refused.subject).toBe("La guardia no recibió tu encomienda");
    expect(refused.text).toContain("Pedido 1234. La rechazó, como lo pediste.");
  });

  it("explica por qué se cerró, con el nombre que usa el condominio para la caseta", () => {
    expect(parcelEmail({ ...base, kind: "closed", reason: "Se devolvió." }).text).toContain("Se devolvió.");
    expect(parcelEmail({ ...base, kind: "arrived", refrigerated: false, term: "guard" }).text).toContain("la guardia");
  });
});
