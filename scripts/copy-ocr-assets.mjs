// Copia a public/ocr el motor de tesseract.js y el modelo de texto en inglés (sirve para la MRZ de la
// cédula), para servirlos desde la propia app y no desde una CDN. Se ejecuta antes de `dev` y `build`;
// el resultado no se versiona (~20 MB): sale de node_modules, con la versión fijada en package-lock.json.
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const output = join(process.cwd(), "public", "ocr");
const core = dirname(require.resolve("tesseract.js-core/package.json"));
const tesseract = dirname(require.resolve("tesseract.js/package.json"));
const model = dirname(require.resolve("@tesseract.js-data/eng/package.json"));

const files = [
  [join(tesseract, "dist", "worker.min.js"), "worker.min.js"],
  // * Solo las variantes LSTM (las que usa mrz-reader.ts); el worker elige una según lo que soporte el celular.
  ...["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"].map(
    (name) => [join(core, name), name],
  ),
  // * El modelo validado con una cédula real (~10 MB comprimido); tesseract.js lo descomprime en el celular.
  [join(model, "4.0.0", "eng.traineddata.gz"), "eng.traineddata.gz"],
];

await mkdir(output, { recursive: true });
await Promise.all(files.map(([from, to]) => copyFile(from, join(output, to))));
console.log(`OCR: ${files.length} archivos copiados a public/ocr.`);
