import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginForm, type LoginFormState } from "./LoginForm";

describe("LoginForm", () => {
  it("parte pidiendo el correo", () => {
    render(<LoginForm action={vi.fn()} />);
    expect(screen.getByLabelText("Correo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviarme un código" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Código de 6 dígitos")).not.toBeInTheDocument();
  });

  it("tras enviar el correo pide el código y permite reenviarlo o cambiar de correo", async () => {
    const action = vi.fn<(state: LoginFormState, formData: FormData) => Promise<LoginFormState>>(async () => ({
      step: "code",
      email: "vecina@ejemplo.invalid",
    }));
    render(<LoginForm action={action} />);
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "vecina@ejemplo.invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviarme un código" }));

    expect(await screen.findByLabelText("Código de 6 dígitos")).toBeInTheDocument();
    expect(screen.getByText("vecina@ejemplo.invalid")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar otro código" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Usar otro correo" })).toBeInTheDocument();
    expect(action.mock.calls[0]?.[1].get("intent")).toBe("request");
  });

  it("muestra el error como alerta", async () => {
    const action = vi.fn(async (): Promise<LoginFormState> => ({
      step: "email",
      error: "Este correo no está habilitado.",
    }));
    render(<LoginForm action={action} />);
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "otro@ejemplo.invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviarme un código" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Este correo no está habilitado."));
  });
});
