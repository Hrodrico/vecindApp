import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CloudUsageMeters } from "./CloudUsageMeters";

const database = { label: "Base de datos", used: "42 MB", limit: "500 MB", percent: 8.4, warning: false };
const photos = {
  label: "Fotos",
  used: "850 MB",
  limit: "1 GB",
  percent: 85,
  warning: true,
  detail: "Muro: 800 MB · Mantención: 50 MB",
};

describe("CloudUsageMeters", () => {
  it("muestra cada espacio contra su límite", () => {
    render(<CloudUsageMeters items={[database]} />);
    expect(screen.getByRole("meter", { name: "Base de datos" })).toHaveAttribute("aria-valuenow", "8.4");
    expect(screen.getByText("42 MB de 500 MB · 8,4 %")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("avisa lo que pasa el 80 %", () => {
    render(<CloudUsageMeters items={[database, photos]} />);
    expect(screen.getByText(/Fotos está sobre el 80 % del plan gratis/)).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Fotos" })).toHaveAttribute("data-warning", "true");
    expect(screen.getByText("Muro: 800 MB · Mantención: 50 MB")).toBeInTheDocument();
  });
});
