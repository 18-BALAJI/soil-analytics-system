import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "SoilSense AI — Soil Analytics & Crop Advisory",
    short_name: "SoilSense AI",
    description:
      "Mobile-first AI soil health diagnostics, nutrient assessment, and crop advisory across 16 regional and global languages.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#090E0B",
    theme_color: "#174B35",
    lang: "en",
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
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "New Soil Analysis",
        short_name: "Soil Analysis",
        description: "Analyze soil NPK, pH, moisture, and field imagery",
        url: "/analysis",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Photo Soil Check",
        short_name: "Photo Check",
        description: "Take or upload a soil or crop leaf photograph",
        url: "/analysis?tab=photo",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Soil Records",
        short_name: "Records",
        description: "View historical farm soil reports and PDFs",
        url: "/records",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
