import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoPicker } from "./PhotoPicker";

function Picker() {
  const [files, setFiles] = useState([new File(["x"], "foto.jpg", { type: "image/jpeg" })]);
  return <PhotoPicker files={files} onChange={setFiles} max={1} onOverflow={vi.fn()} />;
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
});
