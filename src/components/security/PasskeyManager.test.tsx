import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResultAction } from "@/components/ui/action-result";
import { PasskeyManager } from "./PasskeyManager";

const ok = vi.fn(async () => ({ status: "success" as const, message: "Listo" }));
const props = { start: vi.fn(), finish: vi.fn(), deleteAction: ok };

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("PasskeyManager", () => {
  it("lista las passkeys con su detalle y un botón para quitar cada una", () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    render(<PasskeyManager {...props} passkeys={[{ id: "p1", detail: "Agregada: Hoy, 10:15 · Aún sin usar" }]} />);
    const list = screen.getByRole("list", { name: "Tus passkeys" });
    expect(list).toHaveTextContent("Passkey 1");
    expect(list).toHaveTextContent("Aún sin usar");
    expect(screen.getByRole("button", { name: "Quitar passkey 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Agregar passkey" })).toBeInTheDocument();
  });

  it("pide confirmar antes de quitar una passkey y Cancelar la deja", () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    render(<PasskeyManager {...props} passkeys={[{ id: "p1", detail: "Aún sin usar" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Quitar passkey 1" }));
    expect(screen.getByText("¿Quitar la passkey 1?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar" })).toHaveAttribute("type", "submit");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByText("¿Quitar la passkey 1?")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar passkey 1" })).toBeInTheDocument();
  });

  it("marca la passkey de este dispositivo y no ofrece agregar otra", () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    localStorage.setItem("device-passkeys", JSON.stringify(["p2"]));
    render(
      <PasskeyManager
        {...props}
        passkeys={[
          { id: "p1", detail: "Aún sin usar" },
          { id: "p2", detail: "Aún sin usar" },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).not.toHaveTextContent("Este dispositivo");
    expect(items[1]).toHaveTextContent("Este dispositivo");
    expect(screen.queryByRole("button", { name: /Agregar passkey/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Este dispositivo ya tiene su passkey/)).toBeInTheDocument();
  });

  it("si la passkey de este dispositivo ya no existe, vuelve a ofrecer agregar", () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    localStorage.setItem("device-passkeys", JSON.stringify(["borrada"]));
    render(<PasskeyManager {...props} passkeys={[{ id: "p1", detail: "Aún sin usar" }]} />);
    expect(screen.getByRole("button", { name: "Agregar passkey" })).toBeInTheDocument();
  });

  describe("al quitar una passkey", () => {
    const credential = { credentialId: "Y3JlZA", rpId: "app.example.com" };
    const signal = vi.fn(async () => {});

    function removeFirst(deleteAction: ResultAction, stored: unknown) {
      signal.mockClear();
      vi.stubGlobal(
        "PublicKeyCredential",
        Object.assign(function PublicKeyCredential() {}, { signalUnknownCredential: signal }),
      );
      localStorage.setItem("device-passkeys", JSON.stringify(stored));
      render(<PasskeyManager {...props} deleteAction={deleteAction} passkeys={[{ id: "p1", detail: "Sin usar" }]} />);
      fireEvent.click(screen.getByRole("button", { name: "Quitar passkey 1" }));
      fireEvent.click(screen.getByRole("button", { name: "Quitar" }));
    }

    it("registrada en este dispositivo: la olvida y avisa al gestor de contraseñas", async () => {
      removeFirst(ok, [{ id: "p1", credential }, "p2"]);
      await waitFor(() => expect(signal).toHaveBeenCalledExactlyOnceWith(credential));
      expect(JSON.parse(localStorage.getItem("device-passkeys")!)).toEqual([{ id: "p2" }]);
    });

    it("si el servidor no la quitó, no avisa: todavía sirve", async () => {
      const failed = vi.fn(async () => ({ status: "error" as const, message: "No pudimos" }));
      removeFirst(failed, [{ id: "p1", credential }]);
      await waitFor(() => expect(failed).toHaveBeenCalled());
      await waitFor(() => expect(screen.getByRole("button", { name: "Quitar" })).toBeEnabled());
      expect(signal).not.toHaveBeenCalled();
      expect(localStorage.getItem("device-passkeys")).toContain("p1");
    });

    it("guardada antes solo con su id: la olvida sin avisar", async () => {
      removeFirst(ok, ["p1"]);
      await waitFor(() => expect(localStorage.getItem("device-passkeys")).toBe("[]"));
      expect(signal).not.toHaveBeenCalled();
    });

    it("de otro dispositivo: no toca las de este", async () => {
      const deleted = vi.fn(async () => ({ status: "success" as const, message: "Listo" }));
      removeFirst(deleted, [{ id: "p2", credential }]);
      await waitFor(() => expect(deleted).toHaveBeenCalled());
      await waitFor(() => expect(screen.getByRole("button", { name: "Quitar" })).toBeEnabled());
      expect(signal).not.toHaveBeenCalled();
      expect(localStorage.getItem("device-passkeys")).toContain("p2");
    });
  });

  it("sin soporte en el navegador no ofrece agregar", () => {
    vi.stubGlobal("PublicKeyCredential", undefined);
    render(<PasskeyManager {...props} passkeys={[]} />);
    expect(screen.getByText("Aún no tienes passkeys")).toBeInTheDocument();
    expect(screen.getByText("Este navegador no permite passkeys.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Agregar passkey/ })).not.toBeInTheDocument();
  });

  it("con la app de códigos sin confirmar, pide su código antes de agregar o quitar", () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    render(<PasskeyManager {...props} confirmAction={ok} passkeys={[{ id: "p1", detail: "Aún sin usar" }]} />);
    expect(screen.getByLabelText("Código de la app")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quitar passkey 1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Agregar passkey/ })).not.toBeInTheDocument();
  });
});
