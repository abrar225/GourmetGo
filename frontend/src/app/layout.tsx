import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GourmeGo | Premium Food Delivery",
  description: "Experience gourmet food delivered to your doorstep with GourmeGo.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body style={{ 
        fontFamily: 'var(--font-base)', 
        color: 'var(--foreground)',
        background: 'var(--background)'
      }}>
        {children}
      </body>
    </html>
  );
}
