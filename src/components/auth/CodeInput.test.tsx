import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeInput, codeInput } from "./CodeInput";

describe("codeInput", () => {
  it("deja solo los 6 dígitos del código", () => {
    expect(codeInput("12a3 45-6")).toBe("123456");
    expect(codeInput("Código: 1234567")).toBe("123456");
    expect(codeInput("abc")).toBe("");
  });
});

describe("CodeInput", () => {
  it("muestra cada dígito en su casilla y no acepta letras", () => {
    render(
      <form>
        <label htmlFor="code">Código</label>
        <CodeInput id="code" name="code" />
      </form>,
    );
    const input = screen.getByLabelText("Código");
    fireEvent.input(input, { target: { value: "12a3" } });
    expect(input).toHaveValue("123");
    const boxes = input.previousElementSibling?.querySelectorAll("[data-digit]");
    expect([...(boxes ?? [])].map((box) => box.textContent)).toEqual(["1", "2", "3", "", "", ""]);
  });

  it("vacía las casillas cuando se vacía el formulario", () => {
    render(
      <form data-testid="form">
        <label htmlFor="code">Código</label>
        <CodeInput id="code" name="code" />
      </form>,
    );
    const input = screen.getByLabelText("Código");
    fireEvent.input(input, { target: { value: "123456" } });
    fireEvent.reset(screen.getByTestId("form"));
    const boxes = input.previousElementSibling?.querySelectorAll("[data-digit]");
    expect([...(boxes ?? [])].map((box) => box.textContent).join("")).toBe("");
  });

  describe("Pegar código", () => {
    afterEach(() => vi.restoreAllMocks());

    function renderWithClipboard(text: string | Error) {
      const readText = vi.fn(async () => {
        if (text instanceof Error) throw text;
        return text;
      });
      Object.defineProperty(navigator, "clipboard", { value: { readText }, configurable: true });
      render(
        <form>
          <label htmlFor="code">Código</label>
          <CodeInput id="code" name="code" />
        </form>,
      );
      return screen.getByLabelText("Código");
    }

    it("pega el código copiado del correo, aunque venga con espacios", async () => {
      const input = renderWithClipboard(" 123 456\n");
      await userEvent.click(screen.getByRole("button", { name: "Pegar código" }));
      expect(input).toHaveValue("123456");
      expect(input).toHaveFocus();
    });

    it("avisa si lo copiado no es un código o no se puede leer", async () => {
      const input = renderWithClipboard("hola");
      await userEvent.click(screen.getByRole("button", { name: "Pegar código" }));
      expect(input).toHaveValue("");
      expect(screen.getByRole("status")).toHaveTextContent(/no es un código de 6 dígitos/);
    });

    it("sin permiso para leer lo copiado, pide pegarlo a mano", async () => {
      renderWithClipboard(new Error("NotAllowedError"));
      await userEvent.click(screen.getByRole("button", { name: "Pegar código" }));
      expect(screen.getByRole("status")).toHaveTextContent(/Mantén presionadas las casillas/);
    });
  });
});
