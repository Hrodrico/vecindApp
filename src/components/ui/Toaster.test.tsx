import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { notify } from "./notify";
import { Toaster } from "./Toaster";

describe("Toaster", () => {
  it("muestra las notificaciones en la región 'Notificaciones', con botón para cerrarlas", async () => {
    render(<Toaster />);
    act(() => notify.success("Comentario borrado."));
    const region = await screen.findByRole("region", { name: /^Notificaciones/ });
    expect(await screen.findByText("Comentario borrado.")).toBeInTheDocument();
    expect(region).toContainElement(screen.getByText("Comentario borrado."));
    expect(screen.getByRole("button", { name: "Cerrar notificación" })).toBeInTheDocument();
  });
});
