import { describe, expect, it } from "vitest";
import { initialsOf } from "./AppIconImage";

describe("initialsOf", () => {
  it.each([
    ["Santa Herminia", "SH"],
    ["Condominio Los Robles del Sur", "CL"],
    ["Parque", "P"],
  ])("%s → %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});
