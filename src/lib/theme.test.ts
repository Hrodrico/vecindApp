import { describe, expect, it } from "vitest";
import type { ThemeColors } from "@/types/site";
import { themeToCssVars } from "./theme";

const theme: ThemeColors = {
  primary: "#000001",
  primaryForeground: "#000002",
  accent: "#000003",
  accentForeground: "#000004",
  accentText: "#00000a",
  background: "#000005",
  foreground: "#000006",
  surface: "#000007",
  muted: "#000008",
  border: "#000009",
  danger: "#00000b",
  dangerForeground: "#00000c",
  success: "#00000d",
  successForeground: "#00000e",
  accessible: "#1d5fbf",
  accessibleForeground: "#ffffff",
  warning: "#00000f",
  warningForeground: "#000010",
  chart1: "#000011",
  chart2: "#000012",
  chart3: "#000013",
  chart4: "#000014",
};

describe("themeToCssVars", () => {
  it("expone cada color como variable --brand-* en kebab-case", () => {
    expect(themeToCssVars(theme)).toEqual({
      "--brand-primary": "#000001",
      "--brand-primary-foreground": "#000002",
      "--brand-accent": "#000003",
      "--brand-accent-foreground": "#000004",
      "--brand-accent-text": "#00000a",
      "--brand-background": "#000005",
      "--brand-foreground": "#000006",
      "--brand-surface": "#000007",
      "--brand-muted": "#000008",
      "--brand-border": "#000009",
      "--brand-danger": "#00000b",
      "--brand-danger-foreground": "#00000c",
      "--brand-success": "#00000d",
      "--brand-success-foreground": "#00000e",
      "--brand-accessible": "#1d5fbf",
      "--brand-accessible-foreground": "#ffffff",
      "--brand-warning": "#00000f",
      "--brand-warning-foreground": "#000010",
      "--brand-chart-1": "#000011",
      "--brand-chart-2": "#000012",
      "--brand-chart-3": "#000013",
      "--brand-chart-4": "#000014",
    });
  });

  it("agrega las variables --brand-dark-* solo si hay paleta oscura", () => {
    const dark: ThemeColors = { ...theme, primary: "#ffffff", border: "#fffffe" };
    const vars = themeToCssVars(theme, dark) as Record<string, string>;

    expect(vars["--brand-primary"]).toBe("#000001");
    expect(vars["--brand-dark-primary"]).toBe("#ffffff");
    expect(vars["--brand-dark-border"]).toBe("#fffffe");
    expect(Object.keys(vars)).toHaveLength(44);
    expect(Object.keys(themeToCssVars(theme)).some((key) => key.startsWith("--brand-dark-"))).toBe(false);
  });
});
