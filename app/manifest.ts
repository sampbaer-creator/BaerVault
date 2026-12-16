import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BaerVault",
    short_name: "BaerVault",
    description: "A calm, shared home for your household finances.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f5f1ea",
    theme_color: "#082f56",
    lang: "en-US",
    dir: "ltr",
    categories: ["finance", "productivity"],
    prefer_related_applications: false,
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}

