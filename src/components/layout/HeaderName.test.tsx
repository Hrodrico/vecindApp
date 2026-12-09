import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeaderName } from "./HeaderName";

/** jsdom no mide: cada nombre ocupa 10 px por letra y el bloque del header, `space` px. */
let space = 0;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("invisible") ? (this.textContent?.length ?? 0) * 10 : 0;
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute("data-brand") ? space : 0;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const renderIn = (width: number) => {
  space = width;
  const { container } = render(
    <div data-brand>
      <a href="#inicio">
        <HeaderName names={["Santa Herminia IV", "SH IV"]} />
      </a>
    </div>,
  );
  return container.querySelector('[data-name="shown"]')?.textContent;
};

describe("HeaderName", () => {
  it("muestra el nombre completo si cabe", () => {
    expect(renderIn(300)).toBe("Santa Herminia IV");
  });

  it("si no cabe, el corto, sin cortarlo con puntos suspensivos", () => {
    expect(renderIn(120)).toBe("SH IV");
  });

  it("si ni el corto cabe, queda solo el símbolo", () => {
    expect(renderIn(30)).toBeUndefined();
  });

  it("el nombre accesible es siempre el completo", () => {
    renderIn(120);
    expect(screen.getByText("Santa Herminia IV", { selector: ".sr-only" })).toBeInTheDocument();
  });
});
