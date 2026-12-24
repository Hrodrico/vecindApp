import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

/**
 * * La app depende de sus contratos (lib/provider-types.ts), no de un proveedor: solo la carpeta del proveedor puede
 * * importar su SDK, sus archivos internos o los tipos generados de su base.
 */
const sdk = {
  regex: "^@supabase/",
  message: "El SDK va solo en src/lib/providers/supabase/ (ver docs/plataforma.md).",
};
const databaseTypes = {
  regex: "(^|/)types/database$",
  message: "Usa los tipos de la app (src/types/content.ts); los de la base son del proveedor.",
};
/** Los archivos de un proveedor; `except`: el único que ese archivo sí puede importar. */
const providers = (except) => ({
  regex: `(^|/)providers/${except ? `(?!${except}$)` : ""}`,
  message: "Pide lo que necesitas a `provider` (src/lib/provider.ts).",
});
const restrict = (...patterns) => ({ "no-restricted-imports": ["error", { patterns }] });

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/providers/**"],
    rules: restrict(sdk, databaseTypes, providers()),
  },
  // * Elige el proveedor.
  { files: ["src/lib/provider.ts"], rules: restrict(sdk, databaseTypes) },
  // TODO: temporales, mientras se separan los contratos de login, archivos y tareas del sistema.
  {
    files: ["src/proxy.ts", "src/lib/auth.ts", "src/lib/photo-purge.ts", "src/lib/push-send.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  // * Al final: apaga las reglas de ESLint que chocan con el formato de Prettier (él decide el formato).
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Reportes de Playwright: si un E2E falla, guardan JS minificado de las trazas.
    "playwright-report/**",
    "test-results/**",
    // OCR de la cédula: copiado de node_modules (minificado) por scripts/copy-ocr-assets.mjs.
    "public/ocr/**",
  ]),
]);

export default eslintConfig;
