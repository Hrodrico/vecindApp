import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { groupSecret, TotpManager } from "./TotpManager";

const ok = vi.fn(async () => ({ status: "success" as const, message: "Listo" }));

describe("TotpManager", () => {
  it("agrupa la clave de a 4 para copiarla a mano", () => {
    expect(groupSecret("ABCDEFGHIJ")).toBe("ABCD EFGH IJ");
  });

  it("al activarla muestra el QR, la clave y pide el primer código", async () => {
    const user = userEvent.setup();
    const startAction = vi.fn(async () => ({
      ok: true as const,
      factorId: "f1",
      uri: "otpauth://totp/Demo:ana@example.com?secret=ABCDEFGH&issuer=Demo",
      secret: "ABCDEFGH",
    }));
    render(<TotpManager active={false} startAction={startAction} confirmAction={ok} disableAction={ok} />);

    await user.click(screen.getByRole("button", { name: "Activar app de códigos" }));
    expect(screen.getByRole("img", { name: "Código QR para la app de códigos" })).toBeInTheDocument();
    expect(screen.getByText("ABCD EFGH")).toBeInTheDocument();
    expect(screen.getByLabelText("Código de la app")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activar" })).toBeInTheDocument();

    // * "Cancelar" vuelve al botón de activar.
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("img", { name: "Código QR para la app de códigos" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activar app de códigos" })).toBeInTheDocument();
  });

  it("si no se puede preparar, lo dice", async () => {
    const user = userEvent.setup();
    const startAction = vi.fn(async () => ({ ok: false as const, message: "No pudimos preparar la app." }));
    render(<TotpManager active={false} startAction={startAction} confirmAction={ok} disableAction={ok} />);
    await user.click(screen.getByRole("button", { name: "Activar app de códigos" }));
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos preparar la app.");
  });

  it("activa, ofrece desactivarla con un código", () => {
    render(<TotpManager active startAction={vi.fn()} confirmAction={ok} disableAction={ok} />);
    expect(screen.getByText("Activa.")).toBeInTheDocument();
    expect(screen.getByText("Desactivar la app de códigos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Activar app de códigos" })).not.toBeInTheDocument();
  });
});
