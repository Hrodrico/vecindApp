import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VisitorEntryForm, type KnownVisitor, type VisitorFormState } from "./VisitorEntryForm";
import { notify } from "@/components/ui/notify";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

type Action = (state: VisitorFormState, formData: FormData) => Promise<VisitorFormState>;
type Find = (query: { plate?: string; rut?: string }) => Promise<KnownVisitor | null>;

const props = {
  units: [
    { value: "u1", label: "Casa 1" },
    { value: "u2", label: "Casa 2" },
  ],
  kinds: [
    { value: "visit", label: "Visita", hint: "Familia o amigos", countsTowardLimit: true, allowsUnidentified: false },
    {
      value: "contractor",
      label: "Servicio",
      hint: "Maestro, técnico o empresa",
      countsTowardLimit: false,
      allowsUnidentified: false,
    },
    {
      value: "delivery",
      label: "Repartidor",
      hint: "Comida o paquetes",
      countsTowardLimit: false,
      allowsUnidentified: true,
    },
  ],
  parkingOptions: [
    { value: "visitor_spot", label: "Estacionamiento de visitas" },
    { value: "street", label: "Afuera de la casa" },
    { value: "none", label: "Sin vehículo" },
  ],
  spots: [
    { value: "7", label: "Estacionamiento 7", reservedFor: [] },
    { value: "8", label: "Estacionamiento 8", reservedFor: ["u2"], busyUntil: "18:00" },
    { value: "9", label: "Estacionamiento 9", reservedFor: [], overstayed: true },
  ],
  unitLoads: { u1: 4, u2: 1 },
  maxPerUnit: 4,
  idScan: false,
  findAction: vi.fn<Find>(async () => null),
};

/** Escribe el número de la vivienda y la elige en la lista. */
function chooseUnit(label: string) {
  fireEvent.change(screen.getByRole("combobox", { name: "Vivienda a la que va" }), {
    target: { value: label.replace(/\D/g, "") },
  });
  fireEvent.click(screen.getByRole("option", { name: label }));
}

function fill() {
  chooseUnit("Casa 2");
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Juan" } });
  fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: "Pérez" } });
  fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "12.345.678-5" } });
  fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "bbcc12" } });
  fireEvent.change(screen.getByLabelText("Estacionamiento que ocupa"), { target: { value: "7" } });
}

describe("VisitorEntryForm", () => {
  const frequent = [
    {
      unitId: "u2",
      status: "approved" as const,
      rut: "12345678-5",
      plates: [],
      label: "Ana Pérez · Familiar",
    },
  ];

  it("avisa si quien llega es visita frecuente de esa vivienda y sugiere la vivienda", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} frequentVisitors={frequent} />);
    const rut = screen.getByLabelText("RUT");
    fireEvent.change(rut, { target: { value: "12.345.678-5" } });
    fireEvent.blur(rut);
    expect(screen.getByRole("combobox", { name: "Vivienda a la que va" })).toHaveValue("Casa 2");
    expect(screen.getByText(/Visita frecuente de Casa 2 \(Ana Pérez · Familiar\): entra sin anunciarse/)).toBeVisible();
  });

  it("si va a otra vivienda, pide anunciarla", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} frequentVisitors={frequent} />);
    chooseUnit("Casa 1");
    fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "12.345.678-5" } });
    expect(screen.getByText(/Es visita frecuente de Casa 2, no de esta vivienda: anúnciala/)).toBeVisible();
  });

  it("el teléfono se pregunta según el condominio", () => {
    const { unmount } = render(<VisitorEntryForm {...props} action={vi.fn()} phone="hidden" />);
    expect(screen.queryByLabelText(/Teléfono/)).not.toBeInTheDocument();
    unmount();
    render(<VisitorEntryForm {...props} action={vi.fn()} phone="required" />);
    expect(screen.getByLabelText("Teléfono")).toBeInTheDocument();
  });

  it("en el RUT no deja escribir letras, salvo la K final; en un pasaporte sí", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "12a.345.678-k" } });
    expect(screen.getByLabelText("RUT")).toHaveValue("12.345.678-K");
    fireEvent.click(screen.getByLabelText("Es extranjero (sin RUT chileno)"));
    fireEvent.change(screen.getByLabelText("Pasaporte o documento"), { target: { value: "AAB123456" } });
    expect(screen.getByLabelText("Pasaporte o documento")).toHaveValue("AAB123456");
  });

  it("advierte si la vivienda ya llegó al límite de reservas, salvo para un servicio", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    chooseUnit("Casa 1");
    expect(screen.getByText(/Casa 1 ya tiene 4 reservas de estacionamiento vigentes/)).toHaveTextContent(
      "sería la 5.ª",
    );
    fireEvent.click(screen.getByRole("radio", { name: "Servicio" }));
    expect(screen.queryByText(/ya tiene 4 reservas/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Visita" }));
    chooseUnit("Casa 2");
    expect(screen.queryByText(/ya tiene/)).not.toBeInTheDocument();
  });

  it("no deja elegir un estacionamiento ocupado por una visita con el plazo vencido", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    expect(screen.getByRole("option", { name: "Estacionamiento 9 · ocupado (plazo vencido)" })).toBeDisabled();
  });

  it("avisa cuáles son para personas con discapacidad, y se pueden elegir igual", () => {
    const spots = [{ value: "12", label: "Estacionamiento 12", reservedFor: ["u2"], accessible: true }];
    render(<VisitorEntryForm {...props} spots={spots} action={vi.fn()} />);
    expect(
      screen.getByRole("option", { name: "Estacionamiento 12 · libre · personas con discapacidad" }),
    ).toBeEnabled();
    chooseUnit("Casa 2");
    expect(
      screen.getByRole("option", {
        name: "Estacionamiento 12 · reservado por esta vivienda · personas con discapacidad",
      }),
    ).toBeEnabled();
  });

  it("muestra el tipo con su explicación", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    expect(screen.getByRole("radio", { name: "Servicio" })).toHaveAccessibleDescription("Maestro, técnico o empresa");
  });

  it("valida el RUT al salir del campo, lo marca en rojo y lo limpia al corregirlo", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    const rut = screen.getByLabelText("RUT");
    fireEvent.change(rut, { target: { value: "12.345.678-9" } });
    expect(rut).not.toHaveAttribute("aria-invalid");
    fireEvent.blur(rut);
    expect(rut).toHaveAttribute("aria-invalid", "true");
    expect(rut).toHaveAccessibleDescription(/El RUT no es válido/);

    fireEvent.change(rut, { target: { value: "123456785" } });
    expect(rut).not.toHaveAttribute("aria-invalid");
    fireEvent.blur(rut);
    expect(rut).toHaveValue("12.345.678-5");
  });

  it("formatea la patente al escribir, valida la chilena y acepta una extranjera si se marca", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    const plate = screen.getByLabelText("Patente");
    fireEvent.change(plate, { target: { value: "bbcc12" } });
    expect(plate).toHaveValue("BBCC-12");
    fireEvent.change(plate, { target: { value: "ab12" } });
    expect(plate).toHaveValue("AB-12");
    fireEvent.blur(plate);
    expect(plate).toHaveAttribute("aria-invalid", "true");

    // * Extranjera (ej: Argentina): sin formato chileno ni separadores.
    fireEvent.click(screen.getByLabelText("Patente extranjera"));
    expect(plate).not.toHaveAttribute("aria-invalid");
    fireEvent.change(plate, { target: { value: "ab 123 cd" } });
    expect(plate).toHaveValue("AB123CD");
    fireEvent.blur(plate);
    expect(plate).not.toHaveAttribute("aria-invalid");
  });

  it("no deja elegir un estacionamiento ocupado, salvo por la vivienda que lo reservó", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    expect(screen.getByRole("option", { name: "Estacionamiento 7 · libre" })).toBeEnabled();
    expect(screen.getByRole("option", { name: "Estacionamiento 8 · ocupado hasta 18:00" })).toBeDisabled();
    chooseUnit("Casa 2");
    expect(screen.getByRole("option", { name: "Estacionamiento 8 · reservado por esta vivienda" })).toBeEnabled();
  });

  it("al enviar con errores marca los campos y no llama al servidor", () => {
    const action = vi.fn<Action>();
    render(<VisitorEntryForm {...props} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Vivienda a la que va")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("RUT")).toHaveAttribute("aria-invalid", "true");
  });

  it("un repartidor se registra sin identificar: sin nombre ni RUT, con advertencia y patente", async () => {
    const action = vi.fn<Action>(async () => ({ status: "success", message: "ok", entryId: "e1" }));
    render(<VisitorEntryForm {...props} action={action} />);
    expect(screen.queryByLabelText(/Registrar sin identificar/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Repartidor" }));
    fireEvent.click(screen.getByLabelText(/Registrar sin identificar/));
    expect(screen.getByText(/no se podrá saber quién entró/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Nombre")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("RUT")).not.toBeInTheDocument();

    chooseUnit("Casa 2");
    fireEvent.click(screen.getByRole("radio", { name: "Afuera de la casa" }));
    fireEvent.change(screen.getByLabelText("Patente"), { target: { value: "bbcc12" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    const data = action.mock.calls[0][1];
    expect(data.get("unidentified")).toBe("on");
    expect(data.get("plate")).toBe("BBCC-12");
  });

  it("sin identificar y sin vehículo pide cómo reconocerlo", () => {
    const action = vi.fn<Action>();
    render(<VisitorEntryForm {...props} action={action} />);
    fireEvent.click(screen.getByRole("radio", { name: "Repartidor" }));
    fireEvent.click(screen.getByLabelText(/Registrar sin identificar/));
    chooseUnit("Casa 2");
    fireEvent.click(screen.getByRole("radio", { name: "Sin vehículo" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Cómo reconocerlo/)).toHaveAttribute("aria-invalid", "true");
  });

  it("una visita extranjera usa su pasaporte en vez del RUT", () => {
    render(<VisitorEntryForm {...props} action={vi.fn()} />);
    fireEvent.click(screen.getByLabelText("Es extranjero (sin RUT chileno)"));
    const document = screen.getByLabelText("Pasaporte o documento");
    fireEvent.change(document, { target: { value: "aab 123456" } });
    fireEvent.blur(document);
    expect(document).not.toHaveAttribute("aria-invalid");
    expect(document).toHaveValue("AAB123456");
  });

  it("completa los datos de una visita conocida por su RUT", async () => {
    const findAction = vi.fn<Find>(async () => ({
      kind: "contractor",
      unitId: "u2",
      firstName: "María",
      lastName: "Soto",
      rut: "11.111.111-1",
      foreignDocument: false,
      phone: "+56 9 0000 0000",
      plate: "AB-1234",
      lastVisit: "Ayer",
    }));
    render(<VisitorEntryForm {...props} findAction={findAction} action={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("RUT"), { target: { value: "111111111" } });
    fireEvent.blur(screen.getByLabelText("RUT"));

    await waitFor(() => expect(screen.getByLabelText("Nombre")).toHaveValue("María"));
    expect(findAction).toHaveBeenCalledWith({ rut: "11111111-1" });
    expect(screen.getByLabelText("Patente")).toHaveValue("AB-1234");
    expect(screen.getByRole("radio", { name: /Servicio/ })).toBeChecked();
    // * Sugiere la vivienda de su último ingreso.
    expect(screen.getByRole("combobox", { name: "Vivienda a la que va" })).toHaveValue("Casa 2");
    expect(
      screen.getByText("Visita conocida (último ingreso: Ayer, Casa 2): completamos sus datos. Revísalos."),
    ).toBeInTheDocument();
  });

  it("no cambia la vivienda ya elegida por la de su último ingreso y busca una sola vez", async () => {
    const findAction = vi.fn<Find>(async () => ({
      kind: "visit",
      unitId: "u2",
      firstName: "María",
      lastName: "Soto",
      rut: "11.111.111-1",
      foreignDocument: false,
      phone: "",
      plate: "",
      lastVisit: "Ayer",
    }));
    render(<VisitorEntryForm {...props} findAction={findAction} action={vi.fn()} />);
    chooseUnit("Casa 1");
    const rut = screen.getByLabelText("RUT");
    fireEvent.change(rut, { target: { value: "111111111" } });
    fireEvent.blur(rut);
    await waitFor(() => expect(screen.getByLabelText("Nombre")).toHaveValue("María"));
    expect(screen.getByRole("combobox", { name: "Vivienda a la que va" })).toHaveValue("Casa 1");

    // * Se borra el nombre y se vuelve a salir del RUT: reutiliza la respuesta anterior.
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "" } });
    fireEvent.blur(rut);
    await waitFor(() => expect(screen.getByLabelText("Nombre")).toHaveValue("María"));
    expect(findAction).toHaveBeenCalledTimes(1);
  });

  it("envía los datos y tras registrar queda listo para la siguiente visita", async () => {
    const action = vi.fn<Action>(async () => ({
      status: "success",
      message: "Ingreso registrado: Juan Pérez a Casa 2.",
      entryId: "e1",
    }));
    render(<VisitorEntryForm {...props} action={action} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));

    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Ingreso registrado: Juan Pérez a Casa 2."));
    expect(Object.fromEntries(action.mock.calls[0]?.[1] ?? [])).toMatchObject({
      unitId: "u2",
      kind: "visit",
      firstName: "Juan",
      lastName: "Pérez",
      rut: "12.345.678-5",
      parking: "visitor_spot",
      spotId: "7",
    });
    expect(screen.getByLabelText("Nombre")).toHaveValue("");
  });

  it("muestra en rojo los errores que devuelve el servidor y conserva lo escrito", async () => {
    const action = vi.fn<Action>(async () => ({
      status: "error",
      message: "Revisa los campos marcados.",
      fieldErrors: { spotId: "El Estacionamiento 7 está ocupado ahora. Elige otro." },
    }));
    render(<VisitorEntryForm {...props} action={action} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Estacionamiento que ocupa")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(screen.getByLabelText("Estacionamiento que ocupa")).toHaveAccessibleDescription(/está ocupado ahora/);
    expect(screen.getByLabelText("Nombre")).toHaveValue("Juan");
  });
});
