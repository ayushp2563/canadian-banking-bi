import type { Metadata } from "next";
import { Source_Sans_3, Source_Code_Pro } from "next/font/google";
import "./globals.css";

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

const sourceCode = Source_Code_Pro({
  variable: "--font-source-mono",
  subsets: ["latin"],
  weight: ["400", "600"],
});

export const metadata: Metadata = {
  title: "Canadian Retail Banking BI",
  description:
    "Interactive executive dashboard, star schema explorer, SQL lab, and BI kit built on a synthetic Canadian retail banking warehouse.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-CA">
      <body className={`${sourceSans.variable} ${sourceCode.variable} antialiased`}>{children}</body>
    </html>
  );
}
