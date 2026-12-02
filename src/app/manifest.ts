import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Chilakil Owner",
    short_name: "Chilakil",
    description: "Owner app for Chilakil To Go — Glendale and Avondale, tracked separately.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f2f2f2",
    theme_color: "#141414",
    lang: "en",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
