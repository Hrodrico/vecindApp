import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppIconImage, initialsOf } from "./AppIconImage";

describe("initialsOf", () => {
  it.each([
    ["Santa Herminia", "SH"],
    ["Condominio Los Robles del Sur", "CL"],
    ["Parque", "P"],
  ])("%s → %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});

describe("AppIconImage", () => {
  const props = { initials: "SH", background: "#000000", foreground: "#ffffff", size: 512 };

  it("muestra las iniciales sin símbolo", () => {
    render(<AppIconImage {...props} />);
    expect(screen.getByText("SH")).toBeInTheDocument();
  });

  it("muestra el símbolo en vez de las iniciales", () => {
    const { container } = render(<AppIconImage {...props} markSrc="data:image/png;base64,AAAA" />);
    expect(container.querySelector("img")).toHaveAttribute("src", "data:image/png;base64,AAAA");
    expect(screen.queryByText("SH")).not.toBeInTheDocument();
  });
});
