import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { site } from "@/lib/site";
import { publicFileAsDataUrl } from "./brand";

describe("publicFileAsDataUrl", () => {
  it.skipIf(!site.branding.mark)("lee el símbolo del condominio, que vive en /public/logos", async () => {
    const mark = site.branding.mark!;
    // * Solo se lee esa carpeta: en otra, el build no encontraría el archivo.
    expect(mark).toMatch(/^\/logos\/[^/]+$/);
    const [head, body] = (await publicFileAsDataUrl(mark)).split(",");
    expect(head).toBe("data:image/png;base64");
    expect(Buffer.from(body, "base64").equals(readFileSync(join("public", mark)))).toBe(true);
  });
});
