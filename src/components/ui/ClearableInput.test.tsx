import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ClearableInput } from "./ClearableInput";

function Controlled() {
  const [value, setValue] = useState("Ana");
  return (
    <>
      <ClearableInput aria-label="Nombre" value={value} onChange={(e) => setValue(e.target.value)} />
      <span data-testid="value">{value}</span>
    </>
  );
}

describe("ClearableInput", () => {
  it("controlado: la X lo borra (pasa por onChange) y deja el cursor en el campo", () => {
    render(<Controlled />);
    const input = screen.getByLabelText("Nombre");
    fireEvent.click(screen.getByRole("button", { name: "Borrar lo escrito" }));
    expect(input).toHaveValue("");
    expect(screen.getByTestId("value")).toBeEmptyDOMElement();
    expect(input).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Borrar lo escrito" })).not.toBeInTheDocument();
  });

  it("no controlado: la X aparece al escribir y se va al vaciar el formulario", async () => {
    render(
      <form data-testid="form">
        <ClearableInput aria-label="Título" name="title" clearLabel="Borrar el título" />
      </form>,
    );
    const input = screen.getByLabelText("Título");
    expect(screen.queryByRole("button", { name: "Borrar el título" })).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: "Navidad" } });
    expect(screen.getByRole("button", { name: "Borrar el título" })).toBeInTheDocument();
    (screen.getByTestId("form") as HTMLFormElement).reset();
    expect(input).toHaveValue("");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("button", { name: "Borrar el título" })).not.toBeInTheDocument();
  });
});
