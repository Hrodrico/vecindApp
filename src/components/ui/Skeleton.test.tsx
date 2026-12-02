import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SkeletonForm, SkeletonGrid, SkeletonList, SkeletonPage, SkeletonSection } from "./Skeleton";

describe("Skeleton", () => {
  it("anuncia la carga una vez y oculta los bloques al lector de pantalla", () => {
    const { container } = render(
      <SkeletonPage>
        <SkeletonSection>
          <SkeletonList rows={2} />
        </SkeletonSection>
      </SkeletonPage>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Cargando…");
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(container.querySelector("[aria-hidden]")).toBeInTheDocument();
  });

  it("acepta un texto propio", () => {
    render(<SkeletonPage label="Cargando visitas…">{null}</SkeletonPage>);
    expect(screen.getByRole("status")).toHaveTextContent("Cargando visitas…");
  });

  it("dibuja la cantidad pedida de filas, campos y tarjetas", () => {
    const { container: list } = render(<SkeletonList rows={4} />);
    expect(list.firstElementChild?.children).toHaveLength(4);
    // * Cada campo más el botón.
    const { container: form } = render(<SkeletonForm fields={2} />);
    expect(form.firstElementChild?.children).toHaveLength(3);
    const { container: grid } = render(<SkeletonGrid items={5} />);
    expect(grid.firstElementChild?.children).toHaveLength(5);
  });
});
