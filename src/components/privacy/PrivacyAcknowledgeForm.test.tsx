import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PrivacyAcknowledgeForm } from "./PrivacyAcknowledgeForm";

const action = vi.fn(async () => ({ status: "idle" as const }));

describe("PrivacyAcknowledgeForm", () => {
  it("habilita Entendido solo con la casilla marcada", async () => {
    render(<PrivacyAcknowledgeForm action={action} secondary={<a href="/privacidad">Leer el aviso completo</a>} />);
    const button = screen.getByRole("button", { name: "Entendido" });
    const box = screen.getByRole("checkbox", { name: "Declaro haber leído y entendido el aviso de privacidad." });
    expect(button).toBeDisabled();

    await userEvent.click(box);
    expect(button).toBeEnabled();

    await userEvent.click(box);
    expect(button).toBeDisabled();
  });

  it("muestra el enlace al aviso completo", () => {
    render(<PrivacyAcknowledgeForm action={action} secondary={<a href="/privacidad">Leer el aviso completo</a>} />);
    expect(screen.getByRole("link", { name: "Leer el aviso completo" })).toHaveAttribute("href", "/privacidad");
  });
});
