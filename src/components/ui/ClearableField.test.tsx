import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClearableField } from "./ClearableField";

describe("ClearableField", () => {
  it("filtra lo que se escribe y la X lo borra todo, dejando el cursor en el campo", () => {
    const onValueChange = vi.fn();
    render(
      <ClearableField
        id="name"
        label="Nombre"
        clearLabel="Borrar el nombre"
        filter={(text) => text.replace(/\d/g, "")}
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByLabelText("Nombre");
    expect(screen.queryByRole("button", { name: "Borrar el nombre" })).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: "Ana1" } });
    expect(input).toHaveValue("Ana");
    fireEvent.click(screen.getByRole("button", { name: "Borrar el nombre" }));
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(onValueChange).toHaveBeenLastCalledWith("");
  });
});
