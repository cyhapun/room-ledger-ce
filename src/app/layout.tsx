import type { Metadata } from "next";
import "./globals.css";
import { Inter } from "next/font/google";
import { readTheme } from "@/lib/theme";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Quản lý nhà trọ",
  description: "Quản lý phòng, hợp đồng, điện nước và hóa đơn nhà trọ",
  icons: { icon: "/logo.png" },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={inter.variable} data-theme={await readTheme()}>
      <body>{children}</body>
    </html>
  );
}
