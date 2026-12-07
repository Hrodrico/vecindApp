import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Geist } from "next/font/google";
import Script from "next/script";
import { site } from "@/lib/site";
import { navSideInitScript } from "@/lib/navigation";
import { themeInitScript, themeToCssVars } from "@/lib/theme";
import "./globals.css";
import { Toaster } from "@/components/ui/Toaster";
import { FlashToast } from "@/components/ui/FlashToast";
import { FLASH_COOKIE } from "@/lib/flash";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: site.name,
    template: `%s | ${site.shortName}`,
  },
  description: site.description,
  applicationName: site.shortName,
  // * App privada de los vecinos: no debe aparecer en buscadores.
  robots: { index: false, follow: false },
  // * Instalada en la pantalla de inicio de iPhone, se abre a pantalla completa como una app.
  appleWebApp: { capable: true, title: site.shortName, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // * cover: el contenido llega a los bordes y los paddings con env(safe-area-inset-*) evitan el notch.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: site.theme.background },
    { media: "(prefers-color-scheme: dark)", color: (site.themeDark ?? site.theme).background },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: extensiones (ej. LanguageTool) agregan atributos a <html> antes
    // de hidratar. Solo afecta los atributos de esta etiqueta, no a sus hijos.
    <html
      lang={site.locale}
      style={themeToCssVars(site.theme, site.themeDark)}
      className={`${geistSans.variable} h-full antialiased`}
      // globals.css usa scroll-behavior: smooth; así Next lo desactiva al cambiar de ruta.
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col font-sans">
        {/* Aplica el tema guardado o el del sistema antes de pintar, sin destello del claro. */}
        {site.themeDark && (
          <Script id="theme-init" strategy="beforeInteractive">
            {themeInitScript}
          </Script>
        )}
        {/* * Lado de la barra de navegación en computador, antes de pintar: no salta de lado al cargar. */}
        <Script id="nav-side-init" strategy="beforeInteractive">
          {navSideInitScript}
        </Script>
        {children}
        {/* * Notificaciones de toda la app (ej: "Patente BBCC-12 agregada"): una sola vez, aquí. */}
        <Toaster />
        {/* ! Lee la URL (usePathname): en su Suspense, o las rutas con parámetros no regeneran su esqueleto. */}
        <Suspense fallback={null}>
          <FlashToast cookie={FLASH_COOKIE} />
        </Suspense>
        {/* Visitas y páginas vistas en el panel de Vercel (Analytics); fuera de Vercel no envía nada. */}
        <Analytics />
      </body>
    </html>
  );
}
