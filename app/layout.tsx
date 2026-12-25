import type { Metadata } from "next";
import type { ReactNode } from "react";
import './globals.css';

export const metadata: Metadata = {
  title: "FreshBought Team",
  description: "FreshBought staff and delivery workspace.",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
