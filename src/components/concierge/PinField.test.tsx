import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PinField, REVEAL_MS } from "./PinField";

function Harness({ length = 4 }: { length?: number }) {
  const [value, setValue] = useState("");
  return (
    <PinField id="pin" name="pin" label="PIN" length={length} value={value} onChange={setValue} hint="4 dígitos." />
  );
}

const digits = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("[data-digit]")).map((box) =>
    box.querySelector("[data-masked]") ? "•" : box.textContent,
  );

afterEach(() => vi.useRealTimers());

describe("PinField", () => {
  it("muestra una casilla por dígito y oculta lo escrito con puntos", () => {
    const { container } = render(<Harness />);
    const input = screen.getByLabelText("PIN");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAccessibleDescription("4 dígitos.");
    fireEvent.change(input, { target: { value: "12a3" } });
    expect(input).toHaveValue("123");
    expect(digits(container)).toEqual(["•", "•", "•", ""]);
  });

  it("con 6 dígitos, 6 casillas y no deja escribir más", () => {
    const { container } = render(<Harness length={6} />);
    fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "12345678" } });
    expect(screen.getByLabelText("PIN")).toHaveValue("123456");
    expect(digits(container)).toHaveLength(6);
  });

  it("el ojo muestra el PIN unos segundos y vuelve a ocultarlo solo", () => {
    vi.useFakeTimers();
    const { container } = render(<Harness />);
    fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "1234" } });
    const eye = screen.getByRole("button", { name: "Mostrar el PIN" });
    fireEvent.click(eye);
    expect(eye).toHaveAttribute("aria-pressed", "true");
    expect(digits(container)).toEqual(["1", "2", "3", "4"]);
    act(() => vi.advanceTimersByTime(REVEAL_MS));
    expect(eye).toHaveAttribute("aria-pressed", "false");
    expect(digits(container)).toEqual(["•", "•", "•", "•"]);
  });
});
