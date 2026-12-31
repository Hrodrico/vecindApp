import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QrCode } from "./QrCode";

describe("QrCode", () => {
  it("con logo, el símbolo va al centro sobre su color y el nombre accesible no cambia", () => {
    const { container } = render(
      <QrCode value="acceso-previo:p1" label="QR de Ana" logo={{ src: "/logos/simbolo.png", color: "#0B4A58" }} />,
    );
    expect(screen.getByRole("img", { name: "QR de Ana" })).toHaveAttribute("data-code", "acceso-previo:p1");
    expect(container.querySelector("image")).toHaveAttribute("href", "/logos/simbolo.png");
    expect(container.querySelector('rect[fill="#0B4A58"]')).toBeInTheDocument();
  });

  it("sin logo, solo el código", () => {
    const { container } = render(<QrCode value="acceso-previo:p1" label="QR de Ana" />);
    expect(container.querySelector("image")).not.toBeInTheDocument();
  });
});
