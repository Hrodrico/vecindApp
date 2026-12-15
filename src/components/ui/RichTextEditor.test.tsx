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

  it("viñetas en la línea del cursor y Enter sigue la lista; Enter en una viñeta vacía la termina", async () => {
    const { user, area } = setup("Traer");
    area.focus();
    area.setSelectionRange(5, 5);
    await user.click(screen.getByRole("button", { name: "Viñetas" }));
    expect(area.value).toBe("- Traer");
    await user.keyboard("{Enter}");
    expect(area.value).toBe("- Traer\n- ");
    await user.keyboard("{Enter}");
    expect(area.value).toBe("- Traer\n");
  });

  it("lista numerada y cita sobre lo seleccionado", async () => {
    const { user, area } = setup("uno\ndos");
    area.focus();
    area.setSelectionRange(0, 7);
    await user.click(screen.getByRole("button", { name: "Lista numerada" }));
    expect(area.value).toBe("1. uno\n2. dos");
    area.setSelectionRange(0, area.value.length);
    await user.click(screen.getByRole("button", { name: "Cita" }));
    expect(area.value).toBe("> uno\n> dos");
  });

  it("en el celular, los tres puntos despliegan los botones de formato", async () => {
    const { user } = setup();
    const more = screen.getByRole("button", { name: "Formato" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await user.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(more).toHaveAttribute("aria-controls", screen.getByRole("toolbar", { name: "Formato del texto" }).id);
  });

  it("sin el botón de emojis donde no corresponden", () => {
    render(<RichTextEditor id="notes" name="notes" label="Detalle" emojis={false} />);
    expect(screen.queryByRole("button", { name: "Emoji" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Negrita" })).toBeInTheDocument();
  });
});
