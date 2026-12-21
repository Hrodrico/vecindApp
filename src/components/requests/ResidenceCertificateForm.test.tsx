import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ResidenceCertificateForm } from "./ResidenceCertificateForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const props = {
  household: [
    { id: "p1", name: "Ana Demo", rut: "12345678-5" },
    { id: "p2", name: "Andrés Demo" },
  ],
  selfId: "p1",
  purposes: ["Registro Social de Hogares"],
  preview: {
    template: "Certificado para la {vivienda}:\n\n{personas}\n\n{motivo}\n\n{solicitante}",
    communityName: "Condominio Demo",
    unitLabel: "Casa 7",
    requesterName: "Ana Demo",
    locale: "es-CL",
    timeZone: "America/Santiago",
    now: "2026-05-27T15:00:00Z",
  },
  action: vi.fn(async () => ({ status: "idle" as const })),
};

describe("ResidenceCertificateForm", () => {
  it("parte con quien lo pide y la vista previa muestra lo que se enviará", () => {
    render(<ResidenceCertificateForm {...props} />);
    expect(screen.getByRole("checkbox", { name: /Ana Demo, RUT 12.345.678-5/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Andrés Demo, sin RUT registrado/ })).not.toBeChecked();
    const preview = screen.getByRole("region", { name: "Así le llegará a la administración" });
    expect(preview).toHaveTextContent("Certificado para la Casa 7:");
    expect(preview).toHaveTextContent("Ana Demo, RUT 12.345.678-5");
    expect(preview).not.toHaveTextContent("Andrés Demo");
  });

  it("puede pedirlo para otra persona de la vivienda, con el motivo", () => {
    render(<ResidenceCertificateForm {...props} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Ana Demo/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Andrés Demo/ }));
    fireEvent.change(screen.getByLabelText(/¿Para qué lo necesitas\?/), { target: { value: "Beca" } });
    const preview = screen.getByRole("region", { name: "Así le llegará a la administración" });
    expect(preview).toHaveTextContent("Andrés Demo, sin RUT registrado");
    expect(preview).toHaveTextContent("Lo necesito para: Beca.");
    expect(preview).not.toHaveTextContent("Ana Demo, RUT");
  });

  it("el motivo se elige de la lista o se escribe", () => {
    render(<ResidenceCertificateForm {...props} />);
    const field = screen.getByRole("combobox", { name: /¿Para qué lo necesitas\?/ });
    fireEvent.click(screen.getByRole("button", { name: "Ver opciones" }));
    fireEvent.click(screen.getByRole("option", { name: "Registro Social de Hogares" }));
    expect(field).toHaveValue("Registro Social de Hogares");
    fireEvent.change(field, { target: { value: "Matrícula del colegio" } });
    expect(field).toHaveValue("Matrícula del colegio");
    fireEvent.blur(field);
    expect(field).toHaveValue("Matrícula del colegio");
    expect(screen.getByRole("region", { name: "Así le llegará a la administración" })).toHaveTextContent(
      "Lo necesito para: Matrícula del colegio.",
    );
  });

  it("sin nadie marcado no deja enviar", () => {
    render(<ResidenceCertificateForm {...props} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Ana Demo/ }));
    expect(screen.getByRole("button", { name: "Enviar solicitud" })).toBeDisabled();
  });

  it("sin el PDF no muestra la descarga", () => {
    render(<ResidenceCertificateForm {...props} />);
    expect(screen.queryByRole("button", { name: "Descargar PDF" })).not.toBeInTheDocument();
  });

  it("con el PDF no ofrece el correo ni su vista previa: es una vía o la otra", () => {
    render(<ResidenceCertificateForm {...props} pdf={{ action: vi.fn() }} />);
    expect(screen.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Enviar solicitud|Pedir por correo/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Así le llegará a la administración" })).not.toBeInTheDocument();
  });

  it("con el PDF lo pide con las personas marcadas y muestra el error junto al formulario", async () => {
    const download = vi.fn(async (formData: FormData) => {
      expect(formData.getAll("personIds")).toEqual(["p1"]);
      return { status: "error" as const, message: "La administración aún no completa los datos del certificado." };
    });
    render(<ResidenceCertificateForm {...props} pdf={{ action: download }} />);
    fireEvent.click(screen.getByRole("button", { name: "Descargar PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("aún no completa los datos");
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
  });

  it("con el PDF listo lo guarda como archivo", async () => {
    const createObjectURL = vi.fn(() => "blob:certificado");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const download = vi.fn(async () => ({
      status: "success" as const,
      message: "Certificado folio 3 descargado",
      fileName: "certificado-residencia-folio-3.pdf",
      base64: btoa("%PDF-1.7"),
    }));
    render(<ResidenceCertificateForm {...props} pdf={{ action: download }} />);
    fireEvent.click(screen.getByRole("button", { name: "Descargar PDF" }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});
