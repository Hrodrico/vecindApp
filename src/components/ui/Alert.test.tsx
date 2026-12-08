import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Alert } from "./Alert";

describe("Alert", () => {
  it("muestra el texto con su severidad y pasa el rol y el id", () => {
    render(
      <Alert severity="warning" role="status" id="aviso">
        Revisa antes de seguir.
      </Alert>,
    );
    const alert = screen.getByRole("status");
    expect(alert).toHaveTextContent("Revisa antes de seguir.");
    expect(alert).toHaveAttribute("data-severity", "warning");
    expect(alert).toHaveAttribute("id", "aviso");
  });

  it("el ícono es decorativo", () => {
    const { container } = render(<Alert severity="info">Queda pendiente.</Alert>);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden");
  });
});
