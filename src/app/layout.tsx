import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Otacation Broker Flow Monitor",
  description: "BestBrokers-driven broker onboarding automation result portal",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
