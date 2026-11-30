import type { MetadataRoute } from "next";

/** App privada de los vecinos: ningún buscador debe indexarla. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
