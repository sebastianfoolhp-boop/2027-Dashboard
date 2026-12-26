import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "2027", description: "Be productive, not busy.",
  appleWebApp: { capable: true, title: "2027", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/192.png", apple: "/icons/180.png" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0a0a12", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
