import type { MetadataRoute } from "next";

/** Cho phép cài web như một app (Chrome/Edge: nút Cài đặt; iPhone: Thêm vào màn hình chính). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Weekly Report – Team AEM",
    short_name: "Weekly Report",
    description: "Báo cáo tuần team AEM",
    lang: "vi",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F5F6FA",
    theme_color: "#1F2A44",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
