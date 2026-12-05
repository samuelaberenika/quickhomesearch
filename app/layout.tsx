import type { Metadata } from "next";
import "./tailwind.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quick Home Search",
  description:
    "Search UK accommodation by area and jump straight to the booking sites with your dates filled in.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB" className="dark">
      <body>{children}</body>
    </html>
  );
}
