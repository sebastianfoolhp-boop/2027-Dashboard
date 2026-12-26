import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "2027", short_name: "2027", description: "Be productive, not busy.", start_url: "/", scope: "/", display: "standalone",
    background_color: "#1f1020", theme_color: "#1f1020",
    icons: [{ src: "/icons/192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
  };
}
