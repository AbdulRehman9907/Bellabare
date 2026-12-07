import type { MetadataRoute } from "next";

// Lets shoppers add the store to their phone's home screen with the Bellabare arch icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bellabare",
    short_name: "Bellabare",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f4f3",
    theme_color: "#f6f4f3",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
