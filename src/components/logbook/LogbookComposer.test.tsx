import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { LogbookFields } from "@/lib/logbook";
import { saveLogbookDraft } from "@/lib/logbook-draft";
import { LogbookComposer } from "./LogbookComposer";

const rules = {
  maxPhotos: 3,
  maxPhotoDimension: 960,
  maxPhotoBytes: 120_000,
  photoQuality: 0.65,
  thumbDimension: 320,
  thumbMaxBytes: 30_000,
};

type Add = (
  fields: LogbookFields,
  photoCount: number,
  reportIds: string[],
) => Promise<{ status: "success"; message: string; id: string }>;

function setup() {
  const addAction = vi.fn<Add>(async () => ({ status: "success", message: "Novedad anotada.", id: "l1" }));
  const uploadAction = vi.fn(async () => ({ status: "success" as const, message: "" }));
  const { unmount } = render(
    <LogbookComposer
      addAction={addAction}
      uploadAction={uploadAction}
      phrases={[
        { text: "Ronda perimetral sin novedades", notes: "" },
        { text: "Portón revisado", notes: "Cerrado con candado." },
      ]}
      units={[{ value: "casa-14", label: "Casa 14" }]}
      rules={rules}
      timeZone="America/Santiago"
      locale="es-CL"
    />,
  );
  return { addAction, unmount };
}

describe("LogbookComposer", () => {
  it("trae la nota escrita en otra pantalla, una sola vez", () => {
    saveLogbookDraft({ text: "Gato gris en la plaza" });
    setup();
    expect(screen.getByLabelText(/Detalle/)).toHaveValue("Gato gris en la plaza");
    expect(sessionStorage).toHaveLength(0);
  });

  it("el aviso de un vecino se cierra con la novedad, no antes, y se puede dejar abierto", async () => {
    const draft = { text: "Gato suelto. Plaza", reportId: "r1" };
    saveLogbookDraft(draft);
    const { addAction, unmount } = setup();
    expect(screen.getByText("Al anotarlo se cierra el aviso del residente.")).toBeInTheDocument();
    expect(addAction).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole("textbox", { name: "Actividad" }), "Gato suelto");
    await userEvent.click(screen.getByRole("button", { name: "Anotar novedad" }));
    await waitFor(() => expect(addAction).toHaveBeenCalled());
    expect(addAction.mock.calls[0][2]).toEqual(["r1"]);
    await waitFor(() => expect(screen.queryByText(/se cierra el aviso/)).toBeNull());
    unmount();

    saveLogbookDraft(draft);
    const again = setup();
    await userEvent.click(screen.getByRole("button", { name: "No cerrar" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Actividad" }), "Otra cosa");
    await userEvent.click(screen.getByRole("button", { name: "Anotar novedad" }));
    await waitFor(() => expect(again.addAction).toHaveBeenCalled());
    expect(again.addAction.mock.calls[0][2]).toEqual([]);
  });

  it("una hora muy adelantada dice que queda de ayer; una apenas adelantada es un error", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-15T13:00:00Z")); // 10:00 en Santiago
    try {
      setup();
      const time = screen.getByRole("textbox", { name: /^Hora/ });
      await userEvent.type(time, "2350");
      expect(screen.getByText("Se anotará ayer, lun 14 dic.")).toBeInTheDocument();
      await userEvent.clear(time);
      await userEvent.type(time, "1030");
      await userEvent.tab();
      expect(await screen.findByText("Esa hora aún no llega.")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("sin actividad no anota; una frase rápida la llena y se anota con la hora de ahora", async () => {
    const { addAction } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Anotar novedad" }));
    expect(addAction).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Actividad" })).toHaveAttribute("aria-invalid", "true");

    await userEvent.click(screen.getByRole("button", { name: "Ronda perimetral sin novedades" }));
    await userEvent.click(screen.getByRole("button", { name: "Anotar novedad" }));
    await waitFor(() => expect(addAction).toHaveBeenCalled());
    expect(addAction.mock.calls[0]).toEqual([
      { kind: "novelty", time: "", activity: "Ronda perimetral sin novedades", notes: "", unitId: "" },
      0,
      [],
    ]);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Actividad" })).toHaveValue(""));
  });

  it("una frase con detalle llena también el detalle; una sin detalle no borra lo escrito", async () => {
    setup();
    const notes = screen.getByRole("textbox", { name: /^Detalle/ });
    await userEvent.type(notes, "Lo escribí yo");
    await userEvent.click(screen.getByRole("button", { name: "Ronda perimetral sin novedades" }));
    expect(notes).toHaveValue("Lo escribí yo");
    await userEvent.click(screen.getByRole("button", { name: "Portón revisado" }));
    expect(screen.getByRole("textbox", { name: "Actividad" })).toHaveValue("Portón revisado");
    expect(notes).toHaveValue("Cerrado con candado.");
  });

  it("un reclamo pide la vivienda (opcional) y no ofrece las frases", async () => {
    setup();
    await userEvent.click(screen.getByRole("radio", { name: "Reclamo" }));
    expect(screen.getByRole("combobox", { name: "Vivienda (opcional)" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Frases rápidas" })).toBeNull();
    expect(screen.getByRole("button", { name: "Anotar reclamo" })).toBeInTheDocument();
  });
});
