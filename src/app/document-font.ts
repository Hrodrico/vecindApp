import localFont from "next/font/local";

/** * La letra de los PDF (Figtree), para lo que se imprime desde el navegador: el cartel de privacidad y la hoja de la guía. */
export const documentFont = localFont({
  src: [
    { path: "../assets/fuentes-pdf/Figtree-Regular.ttf", weight: "400" },
    { path: "../assets/fuentes-pdf/Figtree-SemiBold.ttf", weight: "600" },
    { path: "../assets/fuentes-pdf/Figtree-Bold.ttf", weight: "700" },
  ],
});
