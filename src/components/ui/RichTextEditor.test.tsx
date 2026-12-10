import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { RichTextEditor } from "./RichTextEditor";

function setup(defaultValue = "Hay corte de agua") {
  const user = userEvent.setup();
  render(<RichTextEditor id="body" name="body" label="Texto" defaultValue={defaultValue} />);
  const area = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Texto" });
  return { user, area };
}

describe("RichTextEditor", () => {
  it("la barra pone y quita la marca de lo seleccionado", async () => {
    const { user, area } = setup();
    area.focus();
    area.setSelectionRange(4, 9);
    await user.click(screen.getByRole("button", { name: "Negrita" }));
    expect(area.value).toBe("Hay *corte* de agua");
    await user.click(screen.getByRole("button", { name: "Negrita" }));
    expect(area.value).toBe("Hay corte de agua");
  });

  it("con el atajo de teclado, como en Word", async () => {
    const { user, area } = setup();
    area.focus();
    area.setSelectionRange(4, 9);
    await user.keyboard("{Control>}i{/Control}");
    expect(area.value).toBe("Hay _corte_ de agua");
  });

  it("la vista previa muestra el formato y el campo sigue en el formulario", async () => {
    const { user, area } = setup("Hay *corte* de agua");
    await user.click(screen.getByRole("button", { name: "Vista previa" }));
    expect(screen.getByRole("button", { name: "Vista previa" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("corte").tagName).toBe("STRONG");
    expect(area).not.toBeVisible();
    expect(area.value).toBe("Hay *corte* de agua");
    expect(screen.getByRole("button", { name: "Negrita" })).toBeDisabled();
  });
});
