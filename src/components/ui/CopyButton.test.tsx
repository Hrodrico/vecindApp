import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CopyButton } from "./CopyButton";

describe("CopyButton", () => {
  it("copia el valor y confirma", async () => {
    const user = userEvent.setup();
    render(<CopyButton value="000-000-000" label="Copiar número de cuenta" />);
    await user.click(screen.getByRole("button", { name: "Copiar número de cuenta" }));
    expect(await navigator.clipboard.readText()).toBe("000-000-000");
    expect(screen.getByText("Copiado", { selector: "[aria-live]" })).toBeInTheDocument();
    expect(screen.getByRole("button").querySelector("[aria-live]")).toBeNull();
  });
});
