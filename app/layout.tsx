import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DataCatalog AI",
  description: "AI-powered data catalog and lineage tool",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}