import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notify } from "@/components/ui/notify";
import { FlashToast } from "./FlashToast";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ usePathname: () => "/muro" }));

describe("FlashToast", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra el aviso que dejó la acción antes de redirigir y lo borra", () => {
    document.cookie = `flash=${encodeURIComponent("Publicación borrada.")}; path=/`;
    render(<FlashToast cookie="flash" />);
    expect(notify.success).toHaveBeenCalledWith("Publicación borrada.");
    expect(document.cookie).not.toContain("flash=Publicaci");
  });

  it("sin aviso no muestra nada", () => {
    render(<FlashToast cookie="flash" />);
    expect(notify.success).not.toHaveBeenCalled();
  });
});
