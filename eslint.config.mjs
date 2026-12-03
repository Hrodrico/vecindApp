import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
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
