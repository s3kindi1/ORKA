import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ORKA — GCC Marketing Intelligence",
  description: "Multi-tenant marketing intelligence platform for the GCC region",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
