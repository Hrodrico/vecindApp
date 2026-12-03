import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
    const boxes = input.previousElementSibling?.querySelectorAll("span");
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
    expect(input.previousElementSibling).toHaveTextContent("");
  });
});
