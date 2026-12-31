import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { KeepScreen, KeptScreen } from "./KeepScreen";

const cover = (container: HTMLElement) => container.querySelector<HTMLElement>("[inert]");

/** Envía el formulario y deja la acción esperando; devuelve cómo terminarla. */
async function submit() {
  let finish = () => {};
  const action = () => new Promise<void>((resolve) => (finish = resolve));
  const view = render(
    <form action={action}>
      <p>Protección de datos personales</p>
      <button>Entendido</button>
      <KeepScreen />
    </form>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Entendido" }));
  return { view, finish: () => finish() };
}

describe("KeepScreen", () => {
  // * jsdom no calcula el diseño: ningún elemento tiene rectángulos.
  beforeAll(() => {
    vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  });

  it("el destino sigue mostrando la pantalla anterior, sin foco ni lectura, y solo una vez", async () => {
    const { view } = await submit();
    view.unmount();

    const first = render(<KeptScreen />);
    expect(cover(first.container)).toBeVisible();
    expect(cover(first.container)).toHaveTextContent("Protección de datos personales");
    expect(cover(first.container)).toHaveAttribute("aria-hidden", "true");
    first.unmount();

    const second = render(<KeptScreen />);
    expect(cover(second.container)).not.toBeVisible();
  });

  it("si la acción termina sin salir de la pantalla (ej: un error), no guarda nada", async () => {
    const { view, finish } = await submit();
    finish();
    // * React avisa el fin del envío en otra pasada.
    await waitFor(() => {
      const { container, unmount } = render(<KeptScreen />);
      const hidden = cover(container)?.hidden;
      unmount();
      expect(hidden).toBe(true);
    });
    view.unmount();
  });
});
