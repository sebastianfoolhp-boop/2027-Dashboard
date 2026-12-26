import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";

const serif = Fraunces({ subsets: ["latin"], variable: "--font-serif" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "2027", description: "Be productive, not busy.",
  appleWebApp: { capable: true, title: "2027", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/192.png", apple: "/icons/180.png" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#1f1020", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${serif.variable} ${sans.variable}`}><body>{children}</body></html>;
}
