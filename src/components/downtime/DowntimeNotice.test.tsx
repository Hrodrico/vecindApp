import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DowntimeNotice } from "./DowntimeNotice";

const noop = async () => {};

describe("DowntimeNotice", () => {
  it("muestra cuándo y se oculta con la X", () => {
    render(<DowntimeNotice title="Mantención programada" text="El sábado de 22:00 a 23:00." dismissAction={noop} />);
    expect(screen.getByRole("status")).toHaveTextContent("Mantención programada");
    expect(screen.getByRole("button", { name: "Ocultar el aviso de mantención hasta mañana" })).toBeInTheDocument();
  });

  it("el día de la mantención no tiene X", () => {
    render(<DowntimeNotice title="Hoy hay mantención" text="De 22:00 a 23:00." />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("al super administrador lo lleva a apagarla", () => {
    render(
      <DowntimeNotice
        title="Modo mantención encendido"
        text="Solo tú puedes entrar."
        link={{ href: "/administracion/modo-mantencion", label: "Ver detalle" }}
      />,
    );
    expect(screen.getByRole("link", { name: "Ver detalle" })).toHaveAttribute(
      "href",
      "/administracion/modo-mantencion",
    );
  });
});
