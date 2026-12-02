import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StayAlert } from "./StayAlert";

describe("StayAlert", () => {
  it("resume los plazos vencidos y por vencer", () => {
    render(<StayAlert overdue={2} soon={1} hint="Avisa a la vivienda." />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "2 visitas con el plazo vencido · 1 por vencer. Avisa a la vivienda.",
    );
  });

  it("no muestra nada sin plazos por atender", () => {
    render(<StayAlert overdue={0} soon={0} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
