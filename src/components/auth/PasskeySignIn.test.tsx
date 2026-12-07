import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PasskeySignIn } from "./PasskeySignIn";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PasskeySignIn", () => {
  it("sin soporte en el navegador no aparece", () => {
    vi.stubGlobal("PublicKeyCredential", undefined);
    const { container } = render(<PasskeySignIn start={vi.fn()} finish={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("si el servidor no da el desafío, muestra su mensaje", async () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    const user = userEvent.setup();
    const start = vi.fn(async () => ({ ok: false as const, message: "El ingreso con passkey no está disponible." }));
    render(<PasskeySignIn start={start} finish={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Entrar con huella o Face ID" }));
    expect(screen.getByRole("alert")).toHaveTextContent("El ingreso con passkey no está disponible.");
  });

  it("si la persona cancela, lo dice sin llamar al servidor", async () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    vi.stubGlobal("navigator", {
      ...navigator,
      credentials: { get: vi.fn(async () => Promise.reject(new DOMException("", "NotAllowedError"))) },
    });
    const user = userEvent.setup();
    const finish = vi.fn();
    const start = vi.fn(async () => ({
      ok: true as const,
      challenge: { challengeId: "c1", options: { challenge: "AQID" } },
    }));
    render(<PasskeySignIn start={start} finish={finish} />);
    await user.click(screen.getByRole("button", { name: "Entrar con huella o Face ID" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Se canceló el ingreso con passkey.");
    expect(finish).not.toHaveBeenCalled();
  });
});
