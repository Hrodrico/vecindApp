import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoPicker } from "./PhotoPicker";

const photo = (name = "foto.jpg") => new File(["x"], name, { type: "image/jpeg" });

/** * `userEvent.upload` quita el foco del campo antes de elegir; en un navegador se queda ahí. */
function choose(input: HTMLElement, file: File) {
  input.focus();
  fireEvent.change(input, { target: { files: [file] } });
}

function Picker({ initial = [photo()], max = 1 }: { initial?: File[]; max?: number }) {
  const [files, setFiles] = useState(initial);
  return <PhotoPicker files={files} onChange={setFiles} max={max} onOverflow={vi.fn()} />;
}

describe("PhotoPicker", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:foto");
    URL.revokeObjectURL = vi.fn();
  });

  it("al quitar una foto, el foco va al botón de agregar", async () => {
    render(<Picker />);
    await userEvent.click(screen.getByRole("button", { name: "Quitar la foto 1" }));
    await waitFor(() => expect(screen.getByLabelText("Agregar fotos")).toHaveFocus());
  });

  it("al llegar al máximo, el foco va a quitar la última foto", async () => {
    render(<Picker initial={[photo()]} max={2} />);
    const input = screen.getByLabelText("Agregar fotos");
    choose(input, photo("otra.jpg"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Quitar la foto 2" })).toHaveFocus());
    expect(screen.queryByLabelText("Agregar fotos")).not.toBeInTheDocument();
  });

  it("si aún caben fotos, el foco sigue en el botón de agregar", async () => {
    render(<Picker initial={[]} max={2} />);
    const input = screen.getByLabelText("Agregar fotos");
    choose(input, photo());
    await screen.findByRole("button", { name: "Quitar la foto 1" });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(input).toHaveFocus();
  });

  it("deja marcar varias solo si cabe más de una", () => {
    const { unmount } = render(<Picker initial={[]} max={1} />);
    expect(screen.getByLabelText("Agregar fotos")).not.toHaveAttribute("multiple");
    unmount();
    render(<Picker initial={[]} max={3} />);
    expect(screen.getByLabelText("Agregar fotos")).toHaveAttribute("multiple");
  });
});
