import type { MetadataRoute } from "next";

// On iPhone, alerts only work once the app is on the home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Opportunity Tracker",
    short_name: "Tracker",
    description: "Watches the news for what you hold, and explains what it could mean.",
    start_url: "/",
    display: "standalone",
    background_color: "#1d2460",
    theme_color: "#1d2460",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
