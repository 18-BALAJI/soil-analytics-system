import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SoilSense AI — Soil Analytics & Crop Advisory",
    short_name: "SoilSense AI",
    description:
      "Mobile-first AI soil health diagnostics, nutrient assessment, and crop advisory across 16 regional and global languages.",
    start_url: "/dashboard",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f5f7f3",
    theme_color: "#174b35",
    categories: ["agriculture", "productivity", "utilities"],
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
        purpose: "maskable",
      },
    ],
  };
}
