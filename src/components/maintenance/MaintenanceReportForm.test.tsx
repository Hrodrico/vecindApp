import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MaintenanceReportForm } from "./MaintenanceReportForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const props = {
  categories: [{ id: "lighting", label: "Iluminación" }],
  units: [{ value: "u7", label: "Casa 7" }],
  rules: {
    maxPhotos: 2,
    maxPhotoDimension: 1600,
    maxPhotoBytes: 500_000,
    photoQuality: 0.8,
    thumbDimension: 480,
    thumbMaxBytes: 60_000,
  },
  uploadAction: vi.fn(),
  detailBase: "/mantencion",
};

describe("MaintenanceReportForm", () => {
  it("marca lo que falta y no envía", () => {
    const startAction = vi.fn();
    render(<MaintenanceReportForm {...props} startAction={startAction} />);
    fireEvent.click(screen.getByRole("button", { name: "Enviar reporte" }));
    expect(startAction).not.toHaveBeenCalled();
    expect(screen.getByLabelText("¿Qué pasa?")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Categoría")).toHaveAttribute("aria-invalid", "true");
  });

  it("envía una de vivienda con la única vivienda del vecino y abre su detalle", async () => {
    const startAction = vi.fn(async () => ({ status: "success" as const, message: "Solicitud enviada.", id: "m9" }));
    render(<MaintenanceReportForm {...props} startAction={startAction} />);
    fireEvent.click(screen.getByLabelText(/En una vivienda/));
    fireEvent.change(screen.getByLabelText("¿Qué pasa?"), { target: { value: "Humedad en el muro" } });
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "lighting" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar reporte" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/mantencion/m9"));
    expect(startAction).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "unit", unitId: "u7", title: "Humedad en el muro" }),
    );
  });

  it("avisa si ya reportaron un problema común de esa categoría", () => {
    const similar = [
      { id: "m1", title: "Luminaria quemada en el pasaje 3", category: "lighting", href: "/mantencion/m1" },
      { id: "m2", title: "Basurero roto", category: "other", href: "/mantencion/m2" },
    ];
    render(<MaintenanceReportForm {...props} startAction={vi.fn()} similar={similar} supportEnabled />);
    expect(screen.queryByRole("complementary", { name: "¿Ya lo reportaron?" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "lighting" } });
    const aside = screen.getByRole("complementary", { name: "¿Ya lo reportaron?" });
    expect(aside).toHaveTextContent("A mí también me pasa");
    expect(screen.getByRole("link", { name: "Luminaria quemada en el pasaje 3" })).toHaveAttribute(
      "href",
      "/mantencion/m1",
    );
    expect(screen.queryByRole("link", { name: "Basurero roto" })).not.toBeInTheDocument();
    // * En una de vivienda no aplica: es un problema de esa casa.
    fireEvent.click(screen.getByLabelText(/En una vivienda/));
    expect(screen.queryByRole("complementary", { name: "¿Ya lo reportaron?" })).not.toBeInTheDocument();
  });
});
