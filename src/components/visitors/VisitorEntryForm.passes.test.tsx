import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ExpectedPass } from "./PassNotice";
import { VisitorEntryForm, type KnownVisitor, type PassLookup, type PassQuery } from "./VisitorEntryForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
// * La cámara no existe en jsdom: el escáner se reemplaza por un botón que "lee" un QR.
vi.mock("./IdScanner", () => ({
  IdScanner: ({ onPass }: { onPass?: (id: string) => void }) => (
    <button type="button" onClick={() => onPass?.("qr-1")}>
      Leer QR
    </button>
  ),
}));

const pass: ExpectedPass = {
  id: "p1",
  unitId: "u1",
  unitLabel: "Casa 1",
  firstName: "Ana",
  lastName: "Soto",
  rut: "12345678-5",
  documentLabel: "RUT 12.345.678-5",
  plate: "BBCC12",
  plateLabel: "BBCC-12",
  phone: "9 1234 5678",
  skipCall: false,
  authorizedBy: "Luis Rojas",
  callHref: "tel:+56900000000",
  searchText: "ana soto casa 1",
};

function setup({
  expected = [],
  found = null,
  unitVisitors = [],
}: { expected?: ExpectedPass[]; found?: PassLookup; unitVisitors?: KnownVisitor[] } = {}) {
  const findPass = vi.fn<(query: PassQuery) => Promise<PassLookup>>(async () => found);
  render(
    <VisitorEntryForm
      units={[
        { value: "u1", label: "Casa 1" },
        { value: "u2", label: "Casa 2" },
      ]}
      kinds={[
        { value: "visit", label: "Visita", hint: "Familia", countsTowardLimit: true, allowsUnidentified: false },
        {
          value: "contractor",
          label: "Servicio",
          hint: "Maestro",
          countsTowardLimit: false,
          allowsUnidentified: false,
          asksCompany: true,
        },
        { value: "delivery", label: "Repartidor", hint: "Comida", countsTowardLimit: false, allowsUnidentified: true },
      ]}
      parkingOptions={[
        { value: "street", label: "Afuera de la casa" },
        { value: "none", label: "Sin vehículo" },
      ]}
      spots={[]}
      unitLoads={{}}
      maxPerUnit={4}
      idScan
      action={vi.fn()}
      findAction={async () => null}
      unitVisitorsAction={async () => unitVisitors}
      passes={{ expected, findAction: findPass }}
    />,
  );
  return { findPass };
}

const unit = () => screen.getByRole("combobox", { name: "Vivienda a la que va" });
function chooseUnit(label: string) {
  fireEvent.change(unit(), { target: { value: label.replace(/\D/g, "") } });
  fireEvent.click(screen.getByRole("option", { name: label }));
}
async function typeRut(value: string) {
  fireEvent.change(screen.getByLabelText("RUT"), { target: { value } });
  await act(async () => void fireEvent.blur(screen.getByLabelText("RUT")));
}

describe("VisitorEntryForm con visitas autorizadas", () => {
  it("al tocar una esperada completa el formulario y dice a quién llamar", () => {
    setup({ expected: [pass] });
    fireEvent.click(screen.getByRole("button", { name: /Casa 1 · Ana Soto/ }));
    expect(unit()).toHaveValue("Casa 1");
    expect(screen.getByLabelText("Nombre")).toHaveValue("Ana");
    expect(screen.getByLabelText("RUT")).toHaveValue("12.345.678-5");
    expect(screen.getByLabelText("Patente")).toHaveValue("BBCC-12");
    expect(screen.getByLabelText(/^Teléfono/)).toHaveValue("9 1234 5678");
    expect(screen.getByRole("link", { name: "Llamar a Luis Rojas" })).toHaveAttribute("href", "tel:+56900000000");
  });

  it("respeta que no llamen, salvo que la patente o la persona no calcen", async () => {
    setup({ expected: [{ ...pass, skipCall: true }] });
    fireEvent.click(screen.getByRole("button", { name: /Ana Soto/ }));
    expect(screen.getByText("No llames a Casa 1.")).toBeVisible();

    fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "ZZZZ99" } });
    expect(screen.getByText(/La patente no es la autorizada/)).toBeVisible();
    expect(screen.getByText(/aunque pidió que no/)).toBeVisible();
    expect(screen.queryByText("No llames a Casa 1.")).toBeNull();

    await typeRut("11.111.111-1");
    expect(screen.getByText(/No es la persona autorizada: Casa 1 espera a Ana Soto/)).toBeVisible();
  });

  it("el QR completa el formulario o dice por qué no sirve", async () => {
    setup({ found: { ok: true, pass } });
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Leer QR" })));
    expect(screen.getByLabelText("Apellido")).toHaveValue("Soto");
  });

  it("un QR que no sirve no completa nada", async () => {
    setup({ found: { ok: false, message: "Este QR ya se usó." } });
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Leer QR" })));
    expect(screen.getByText("Este QR ya se usó.")).toBeVisible();
    expect(screen.getByLabelText("Nombre")).toHaveValue("");
  });

  it("reconoce el RUT sin el QR y completa solo lo vacío", async () => {
    const { findPass } = setup({ found: { ok: true, pass } });
    await typeRut("12.345.678-5");
    expect(findPass).toHaveBeenCalledWith({ rut: "12345678-5" });
    expect(unit()).toHaveValue("Casa 1");
    expect(screen.getByLabelText("Nombre")).toHaveValue("Ana");
  });

  it("si la caseta ya eligió otra casa, no la cambia y lo advierte", async () => {
    setup({ found: { ok: true, pass } });
    chooseUnit("Casa 2");
    await typeRut("12.345.678-5");
    expect(unit()).toHaveValue("Casa 2");
    expect(screen.getByText(/está en la lista de Casa 1, no de esta vivienda/)).toBeVisible();
  });

  it("encuentra por casa y nombre a quien ya vino", async () => {
    setup({
      unitVisitors: [
        {
          kind: "visit",
          unitId: "u2",
          firstName: "Pedro",
          lastName: "Muñoz",
          rut: "11.111.111-1",
          foreignDocument: false,
          phone: "",
          plate: "",
          lastVisit: "ayer, 10:00",
        },
      ],
    });
    chooseUnit("Casa 2");
    await act(async () => void fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "ped" } }));
    fireEvent.click(screen.getByRole("button", { name: "Pedro Muñoz" }));
    expect(screen.getByLabelText("RUT")).toHaveValue("11.111.111-1");
    expect(screen.getByText(/Confirma su RUT antes de registrarla/)).toBeVisible();
  });

  describe("de una empresa", () => {
    const company: ExpectedPass = {
      ...pass,
      company: "Aires Sur",
      extraPlates: ["DDFF34"],
      plateLabel: "BBCC-12, DDFF-34",
    };

    it("desde la lista completa la empresa y el encargado; la patente la mira la caseta", () => {
      setup({ expected: [company] });
      fireEvent.click(screen.getByRole("button", { name: /Casa 1 · Aires Sur \(Ana Soto\)/ }));
      expect(screen.getByRole("radio", { name: "Servicio" })).toBeChecked();
      expect(screen.getByLabelText(/^Empresa/)).toHaveValue("Aires Sur");
      expect(screen.getByLabelText("Nombre")).toHaveValue("Ana");
      expect(screen.getByLabelText("Patente")).toHaveValue("");
      expect(screen.getByText(/Llama siempre a la casa/)).toBeVisible();
      fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "DDFF34" } });
      expect(screen.getByText(/Llama siempre a la casa/)).toBeVisible();
      fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "ZZZZ99" } });
      expect(screen.getByText(/Ese vehículo no está en la lista de Aires Sur/)).toBeVisible();
    });

    it("por la patente no supone quién conduce, y si es otro pide anotarlo", async () => {
      setup({ found: { ok: true, pass: { ...company, arrived: true } } });
      fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "DDFF34" } });
      await act(async () => void fireEvent.blur(screen.getByLabelText("Patente")));
      expect(unit()).toHaveValue("Casa 1");
      expect(screen.getByLabelText("Patente")).toHaveValue("DDFF-34");
      expect(screen.getByLabelText("Nombre")).toHaveValue("");
      expect(screen.getByLabelText("RUT")).toHaveValue("");
      await typeRut("11.111.111-1");
      expect(screen.getByText(/No es el encargado: Aires Sur viene a cargo de Ana Soto/)).toBeVisible();
    });

    it("los días siguientes la encuentra por la casa y la empresa", async () => {
      setup({
        unitVisitors: [
          {
            kind: "contractor",
            unitId: "u2",
            firstName: "Luis",
            lastName: "Rojas",
            rut: "11.111.111-1",
            foreignDocument: false,
            phone: "",
            plate: "BBCC-12",
            company: "Aires Sur",
            lastVisit: "ayer, 10:00",
          },
        ],
      });
      chooseUnit("Casa 2");
      fireEvent.click(screen.getByRole("radio", { name: "Servicio" }));
      await act(async () => void fireEvent.change(screen.getByLabelText(/^Empresa/), { target: { value: "aires" } }));
      const known = screen.getByRole("button", { name: "Luis Rojas · Aires Sur · BBCC-12" });
      known.focus();
      fireEvent.click(known);
      expect(screen.getByLabelText(/^Empresa/)).toHaveValue("Aires Sur");
      expect(screen.getByLabelText("RUT")).toHaveValue("11.111.111-1");
      // * La lista desaparece al elegir: el foco va a lo que hay que confirmar.
      await waitFor(() => expect(screen.getByLabelText("RUT")).toHaveFocus());
    });
  });
});
