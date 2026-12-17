import { describe, expect, it } from "vitest";
import { REQUIRED_MESSAGE } from "./form-schemas";
import {
  findVisitorPass,
  parseVisitorPass,
  passAwaited,
  passCode,
  passDays,
  passFullDay,
  passIdFromCode,
  passMessage,
  passMismatch,
  passProblem,
  passStatus,
  type VisitorPassFields,
} from "./visitor-passes";

const today = "2026-12-14";
const contractor = { unitId: "a", company: "Aires Sur", rut: "12345678-5", plate: "BBCC12", extraPlates: ["DDFF34"] };
const id = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("código del QR", () => {
  it("va y vuelve, y no acepta otros códigos", () => {
    expect(passIdFromCode(passCode(id))).toBe(id);
    expect(passIdFromCode(` ${passCode(id)}\n`)).toBe(id);
    expect(passIdFromCode(id)).toBeNull();
    expect(passIdFromCode("acceso-previo:otra-cosa")).toBeNull();
    expect(passIdFromCode("https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5")).toBeNull();
  });
});

describe("passStatus y passProblem", () => {
  it("sirve solo el día elegido, una vez y si no se anuló", () => {
    expect(passStatus({ visitOn: today }, today)).toBe("today");
    expect(passStatus({ visitOn: "2026-12-15" }, today)).toBe("upcoming");
    expect(passStatus({ visitOn: "2026-12-13" }, today)).toBe("expired");
    expect(passStatus({ visitOn: today, usedAt: "2026-12-14T12:00:00Z" }, today)).toBe("used");
    expect(passStatus({ visitOn: today, cancelledAt: "2026-12-14T12:00:00Z" }, today)).toBe("cancelled");
  });

  it("la de una empresa sirve todo su día, pero deja de esperarse al llegar el primero", () => {
    const used = { visitOn: today, usedAt: "2026-12-14T12:00:00Z", company: "Aires Sur" };
    expect(passStatus(used, today)).toBe("today");
    expect(passStatus(used, "2026-12-15")).toBe("used");
    expect(passAwaited({ ...used, usedAt: undefined }, today)).toBe(true);
    expect(passAwaited(used, today)).toBe(false);
  });

  it("explica a la caseta por qué un QR no sirve", () => {
    expect(passProblem("today", { day: "hoy" })).toBeNull();
    expect(passProblem("used", { day: "hoy", usedAt: "hoy, 15:20" })).toContain("ya se usó (hoy, 15:20)");
    expect(passProblem("upcoming", { day: "mañana" })).toContain("para otro día: mañana");
  });
});

describe("findVisitorPass y passMismatch", () => {
  const own = { unitId: "a", rut: "12345678-5", plate: "BBCC12" };
  const other = { unitId: "b", rut: "12345678-5" };
  const foreign = { unitId: "a", foreignId: "AAB123456" };

  it("prefiere la de la vivienda a la que va", () => {
    expect(findVisitorPass([other, own], { unitId: "a", rut: "12345678-5" })).toBe(own);
    expect(findVisitorPass([other], { unitId: "a", rut: "12345678-5" })).toBe(other);
    expect(findVisitorPass([own, foreign], { unitId: "a", foreignId: "AAB123456" })).toBe(foreign);
    // * Sin documento escrito, nadie calza (dos `undefined` no son la misma persona).
    expect(findVisitorPass([own, foreign], { unitId: "a" })).toBeUndefined();
  });

  it("detecta otra persona, otra casa u otro vehículo", () => {
    expect(passMismatch(own, { unitId: "a", rut: "12345678-5", plate: "BBCC12" })).toBeNull();
    expect(passMismatch(own, { unitId: "a" })).toBeNull();
    expect(passMismatch(own, { unitId: "a", rut: "11111111-1" })).toBe("person");
    expect(passMismatch(own, { unitId: "b", rut: "12345678-5" })).toBe("unit");
    expect(passMismatch(own, { unitId: "a", rut: "12345678-5", plate: "ZZZZ99" })).toBe("plate");
    expect(passMismatch(other, { unitId: "b", rut: "12345678-5", plate: "ZZZZ99" })).toBe("plate");
  });
});

describe("empresas", () => {
  it("se encuentra por cualquiera de sus patentes; una visita, solo por su documento", () => {
    expect(findVisitorPass([contractor], { unitId: "a", rut: "11111111-1", plate: "DDFF34" })).toBe(contractor);
    expect(findVisitorPass([contractor], { unitId: "a", plate: "ZZZZ99" })).toBeUndefined();
    const visit = { ...contractor, company: undefined, extraPlates: undefined };
    expect(findVisitorPass([visit], { unitId: "a", plate: "BBCC12" })).toBeUndefined();
  });

  it("avisa si conduce otro o el vehículo no está en la lista, salvo que no hayan anotado patentes", () => {
    const visitor = { unitId: "a", rut: "12345678-5" };
    expect(passMismatch(contractor, { ...visitor, plate: "DDFF34" })).toBeNull();
    expect(passMismatch(contractor, { ...visitor, plate: "ZZZZ99" })).toBe("plate");
    expect(passMismatch(contractor, { ...visitor, rut: "11111111-1", plate: "DDFF34" })).toBe("person");
    const unknown = { ...contractor, plate: undefined, extraPlates: [] };
    expect(passMismatch(unknown, { ...visitor, plate: "ZZZZ99" })).toBeNull();
  });
});

describe("parseVisitorPass", () => {
  const fields: VisitorPassFields = {
    kind: "visit",
    company: "",
    plate2: "",
    plate3: "",
    firstName: " Ana ",
    lastName: "Soto",
    rut: "12.345.678-5",
    foreignDocument: "",
    plate: "",
    foreignPlate: "",
    phone: "",
    visitOn: today,
    skipCall: "",
  };
  const context = { unitId: "a", today };

  it("normaliza los datos", () => {
    expect(parseVisitorPass({ ...fields, plate: "bbcc-12", skipCall: "on" }, context)).toEqual({
      ok: true,
      input: expect.objectContaining({
        unitId: "a",
        firstName: "Ana",
        rut: "12345678-5",
        plate: "BBCC12",
        skipCall: true,
        visitOn: today,
      }),
    });
  });

  it("el teléfono es opcional, se valida si lo escribe y no se guarda si el condominio no lo usa", () => {
    expect(parseVisitorPass(fields, context)).toMatchObject({ ok: true, input: { phone: undefined } });
    expect(parseVisitorPass({ ...fields, phone: "912345678" }, context)).toMatchObject({
      input: { phone: "9 1234 5678" },
    });
    expect(parseVisitorPass({ ...fields, phone: "123" }, context)).toMatchObject({
      ok: false,
      fieldErrors: { phone: expect.any(String) },
    });
    // * Aunque la caseta lo exija, quien autoriza puede no saberlo.
    expect(parseVisitorPass(fields, { ...context, phone: "required" }).ok).toBe(true);
    const hidden = parseVisitorPass({ ...fields, phone: "912345678" }, { ...context, phone: "hidden" });
    expect(hidden).toMatchObject({ ok: true, input: { phone: undefined } });
  });

  it("una empresa lleva su nombre, hasta 3 patentes y nunca pide que no llamen", () => {
    const company = { ...fields, kind: "company", skipCall: "on" };
    expect(parseVisitorPass(company, context)).toMatchObject({ ok: false, fieldErrors: { company: REQUIRED_MESSAGE } });
    expect(
      parseVisitorPass(
        { ...company, company: "  Aires   Sur ", plate: "", plate2: "bbcc-12", plate3: "BBCC12" },
        context,
      ),
    ).toMatchObject({
      ok: true,
      // * Sin huecos ni repetidas.
      input: { company: "Aires Sur", plate: "BBCC12", extraPlates: [], skipCall: false },
    });
    expect(parseVisitorPass({ ...company, company: "Aires Sur", plate2: "1" }, context)).toMatchObject({
      fieldErrors: { plate2: expect.any(String) },
    });
  });

  it("lo que quedó escrito como empresa no cuenta si es una visita", () => {
    const parsed = parseVisitorPass({ ...fields, company: "Aires Sur", plate2: "1" }, context);
    expect(parsed.ok && parsed.input.company).toBeUndefined();
    expect(parsed.ok).toBe(true);
  });

  it("exige nombre y RUT, y un día entre hoy y 7 días más", () => {
    const empty = parseVisitorPass({ ...fields, firstName: "", rut: "" }, context);
    expect(empty).toMatchObject({ ok: false, fieldErrors: { firstName: expect.any(String), rut: expect.any(String) } });
    expect(parseVisitorPass({ ...fields, visitOn: "2026-12-21" }, context).ok).toBe(true);
    for (const visitOn of ["2026-12-13", "2026-12-22", "mañana"]) {
      expect(parseVisitorPass({ ...fields, visitOn }, context)).toMatchObject({
        ok: false,
        fieldErrors: { visitOn: expect.any(String) },
      });
    }
  });
});

describe("día y mensaje", () => {
  it("ofrece hoy y los 7 días siguientes, también al cambiar de año", () => {
    expect(passDays("2026-12-28")).toHaveLength(8);
    expect(passDays("2026-12-28").at(-1)).toBe("2027-01-04");
  });

  it("el mensaje dice la fecha completa y no lleva el RUT", () => {
    const day = passFullDay("2026-12-19", "es-CL");
    expect(day).toMatch(/sábado.*19 de diciembre/);
    const message = passMessage({
      firstName: "Ana",
      day,
      communityName: "Condominio Prueba",
      privacyUrl: "https://prueba.example.com/privacidad",
    });
    expect(message).toContain(day);
    expect(message).toMatch(/Cómo se cuidan tus datos: https:\/\/prueba\.example\.com\/privacidad$/);
    expect(message).not.toMatch(/vehículo/);
    expect(message).not.toMatch(/\d{7}/);
  });
});
