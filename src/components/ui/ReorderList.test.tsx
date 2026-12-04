import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notify } from "@/components/ui/notify";
import type { ActionResult } from "./action-result";
import { ReorderList, type ReorderItem } from "./ReorderList";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const items: ReorderItem[] = ["Ana", "Beto", "Carla"].map((name) => ({
  key: name.toLowerCase(),
  name,
  summary: <p>{name}</p>,
}));

const names = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((item) => item.dataset.reorderKey);

/** Una acción que responde cuando el test lo decide. */
function pendingAction() {
  let respond: (result: ActionResult) => void = () => {};
  const action = vi.fn(() => new Promise<ActionResult>((resolve) => (respond = resolve)));
  return { action, respond: (result: ActionResult) => respond(result) };
}

describe("ReorderList", () => {
  beforeEach(() => vi.clearAllMocks());

  it("no deja subir al primero ni bajar al último", () => {
    render(<ReorderList items={items} action={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Subir a Ana" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar a Ana" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bajar a Carla" })).toBeDisabled();
  });

  it("mueve al tocar, sin esperar al servidor, y no deja tocar otra flecha mientras guarda", async () => {
    const { action, respond } = pendingAction();
    render(<ReorderList items={items} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Bajar a Ana" }));
    await waitFor(() => expect(names()).toEqual(["beto", "ana", "carla"]));
    expect(screen.getByRole("button", { name: "Bajar a Carla" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar a Ana" })).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(screen.getByRole("button", { name: "Bajar a Ana" }));
    expect(action).toHaveBeenCalledTimes(1);

    respond({ status: "success", message: "Contacto bajado." });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bajar a Ana" })).not.toHaveAttribute("aria-disabled"),
    );
    expect(notify.success).not.toHaveBeenCalled();
    expect(screen.getByText("Ana bajado.")).toBeInTheDocument();
  });

  it("si el servidor no lo guarda, vuelve a su lugar y lo avisa", async () => {
    const { action, respond } = pendingAction();
    render(<ReorderList items={items} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Subir a Carla" }));
    await waitFor(() => expect(names()).toEqual(["ana", "carla", "beto"]));
    respond({ status: "error", message: "Ya no existe. Recarga la página." });
    await waitFor(() => expect(names()).toEqual(["ana", "beto", "carla"]));
    expect(notify.error).toHaveBeenCalledWith("Ya no existe. Recarga la página.");
  });
});
