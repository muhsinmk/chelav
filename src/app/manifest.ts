import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Chelav — Expense Tracker",
    short_name: "Chelav",
    description:
      "Fast multi-user personal finance management backed by Neon Serverless Postgres",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#060304",
    theme_color: "#2a070d",
    categories: ["finance", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
    shortcuts: [
      {
        name: "Transactions",
        short_name: "Transactions",
        url: "/transactions",
      },
      {
        name: "Credit Cards",
        short_name: "Cards",
        url: "/cards",
      },
      {
        name: "Reports",
        short_name: "Reports",
        url: "/reports",
      },
    ],
  };
}
