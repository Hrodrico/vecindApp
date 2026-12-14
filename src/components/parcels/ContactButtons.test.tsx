import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ContactButtons } from "./ContactButtons";

const contacts = [{ name: "Ana Soto", message: "Hola Ana", whatsappHref: "https://wa.me/56900000000" }];

describe("ContactButtons", () => {
  beforeEach(() => Object.assign(navigator, { canShare: () => true }));
  afterEach(() => Object.assign(navigator, { canShare: undefined }));

  it("sin foto, solo ofrece el mensaje de texto", () => {
    render(<ContactButtons contacts={contacts} />);
    expect(screen.getByRole("link", { name: "Avisar por WhatsApp" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /con foto/ })).toBeNull();
  });

  it("con foto, también ofrece enviarla", () => {
    render(<ContactButtons contacts={contacts} photoSrc="/foto" />);
    expect(screen.getByRole("link", { name: "Avisar por WhatsApp" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Enviar con foto" })).toBeVisible();
  });

  it("sin celular, dice qué hacer según si el condominio usa citófono", () => {
    const contacts = [{ name: "Ana Soto", message: "Hola Ana" }];
    const { rerender } = render(<ContactButtons contacts={contacts} photoSrc="/foto" />);
    expect(screen.getByText("Sin celular: pide a la administración que lo agregue.")).toBeVisible();
    rerender(<ContactButtons contacts={contacts} photoSrc="/foto" intercom />);
    expect(screen.getByText("Sin celular: avísale por citófono.")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
