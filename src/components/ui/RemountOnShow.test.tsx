import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity, useState } from "react";
import { describe, expect, it } from "vitest";
import { RemountOnShow } from "./RemountOnShow";

function Field() {
  const [value, setValue] = useState("Sala de basura cerrada");
  return <input aria-label="Título" value={value} onChange={(event) => setValue(event.target.value)} />;
}

function Page({ visible }: { visible: boolean }) {
  return (
    <Activity mode={visible ? "visible" : "hidden"}>
      <RemountOnShow>
        <Field />
      </RemountOnShow>
    </Activity>
  );
}

describe("RemountOnShow", () => {
  it("al volver a mostrarse, su contenido parte de nuevo", async () => {
    const { rerender } = render(<Page visible />);
    const field = () => screen.getByRole("textbox", { name: "Título", hidden: true });
    await userEvent.clear(field());
    await userEvent.type(field(), "Otro texto");
    expect(field()).toHaveValue("Otro texto");

    await act(async () => rerender(<Page visible={false} />));
    await act(async () => rerender(<Page visible />));
    expect(field()).toHaveValue("Sala de basura cerrada");
  });

  it("mientras sigue a la vista, conserva lo escrito", async () => {
    const { rerender } = render(<Page visible />);
    await userEvent.type(screen.getByRole("textbox", { name: "Título" }), " hoy");
    await act(async () => rerender(<Page visible />));
    expect(screen.getByRole("textbox", { name: "Título" })).toHaveValue("Sala de basura cerrada hoy");
  });
});
