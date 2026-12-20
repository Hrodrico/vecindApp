import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FavoriteButton } from "./FavoriteButton";

describe("FavoriteButton", () => {
  it("dice qué hace según si ya es favorito", () => {
    const action = vi.fn();
    const { rerender } = render(
      <FavoriteButton itemKey="solicitudes:reportadas" title="Reportadas por mes" favorite={false} action={action} />,
    );
    expect(screen.getByRole("button", { name: "Agregar Reportadas por mes a tu inicio" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    rerender(<FavoriteButton itemKey="solicitudes:reportadas" title="Reportadas por mes" favorite action={action} />);
    expect(screen.getByRole("button", { name: "Quitar Reportadas por mes de tu inicio" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("envía la clave y si se marca o se quita", async () => {
    const action = vi.fn(async () => ({ status: "success" as const, message: "Listo." }));
    render(
      <FavoriteButton itemKey="tu-vivienda:own.parcels" title="Tus encomiendas" favorite={false} action={action} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Agregar Tus encomiendas/ }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    const form = action.mock.calls[0] as unknown as [unknown, FormData];
    expect(form[1].get("key")).toBe("tu-vivienda:own.parcels");
    expect(form[1].get("favorite")).toBe("1");
  });
});
