import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "LPU Campus Tour & Satellite Map Navigator",
  description:
    "Explore Lovely Professional University with satellite imagery, a campus map, a historical Main Gate photo, and OpenStreetMap walking directions.",
  icons: {
    icon: "/lpu-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="antialiased min-h-screen bg-lpu-blue-light text-lpu-black">
        {children}
      </body>
    </html>
  );
}
