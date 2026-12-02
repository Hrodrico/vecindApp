import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormMessage } from "./FormMessage";

describe("FormMessage", () => {
  it("sin resultado no muestra nada, pero deja el aviso listo para el lector de pantalla", () => {
    const { container } = render(<FormMessage state={{ status: "idle" }} />);
    expect(container.querySelector("[aria-live]")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("el error es una alerta; el éxito y el progreso, un estado", () => {
    const { rerender } = render(<FormMessage state={{ status: "error", message: "La patente no es válida." }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("La patente no es válida.");
    rerender(<FormMessage state={{ status: "success", message: "Reservado." }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Reservado.");
    rerender(<FormMessage state={{ status: "working", message: "Subiendo foto 1 de 2…" }} variant="boxed" />);
    expect(screen.getByRole("status")).toHaveTextContent("Subiendo foto 1 de 2…");
  });
});
