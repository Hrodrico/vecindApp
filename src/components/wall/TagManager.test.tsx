import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TagManager, type TagManagerItem } from "./TagManager";
import type { FormState } from "./types";
import { notify } from "@/components/ui/notify";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const tags: TagManagerItem[] = [
  { id: "t1", name: "Navidad", active: true, postCount: 3 },
  { id: "t2", name: "Halloween", active: false, postCount: 1 },
  { id: "t3", name: "Avisos", active: true, postCount: 0 },
];

type Action = (state: FormState, formData: FormData) => Promise<FormState>;
const idle: Action = async () => ({ status: "idle" });

describe("TagManager", () => {
  it("muestra cada etiqueta con su estado y cuántas publicaciones la usan", () => {
    render(<TagManager tags={tags} maxLength={40} manageAction={idle} />);
    const [navidad, halloween] = within(screen.getByRole("list", { name: "Etiquetas" })).getAllByRole("listitem");
    expect(navidad).toHaveTextContent("NavidadActiva3 publicaciones");
    expect(halloween).toHaveTextContent("HalloweenDesactivada1 publicación");
    expect(screen.getByRole("button", { name: "Activar la etiqueta Halloween" })).toBeInTheDocument();
  });

  it("al eliminar advierte cuántas publicaciones quedan sin etiqueta y sugiere desactivar", () => {
    render(<TagManager tags={tags} maxLength={40} manageAction={idle} />);
    const [navidad, halloween, avisos] = within(screen.getByRole("list", { name: "Etiquetas" })).getAllByRole(
      "listitem",
    );
    expect(navidad).toHaveTextContent(
      "Las 3 publicaciones que la usan quedarán sin etiqueta. Si solo quieres dejar de usarla, desactívala.",
    );
    expect(halloween).toHaveTextContent("La publicación que la usa quedará sin etiqueta.");
    expect(avisos).toHaveTextContent("Ninguna publicación la usa.");
  });

  it("renombra enviando el id, la intención y el nombre nuevo", async () => {
    const manageAction = vi.fn<Action>(async () => ({
      status: "success",
      message: '"Navidad" ahora se llama "Navidad y Año Nuevo".',
    }));
    render(<TagManager tags={tags} maxLength={40} manageAction={manageAction} />);
    fireEvent.change(screen.getByLabelText("Nuevo nombre de Navidad"), { target: { value: "Navidad y Año Nuevo" } });
    fireEvent.click(within(screen.getAllByRole("listitem")[0]).getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(expect.stringContaining("ahora se llama")));
    expect(Object.fromEntries(manageAction.mock.calls[0]?.[1] ?? [])).toEqual({
      id: "t1",
      intent: "rename",
      name: "Navidad y Año Nuevo",
    });
  });
});
