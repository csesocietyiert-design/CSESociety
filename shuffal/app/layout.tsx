import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import PortalLegalBar from "@/components/PortalLegalBar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "https://csesociety.iert.ac.in",
  ),
  title: "CSE Society Portal",
  description: "CSE Society Management System",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/logo-compact.png",
  },
  openGraph: {
    title: "CSE Society Portal",
    description: "CSE Society Management System",
    type: "website",
    images: [{ url: "/logo.png", width: 500, height: 382, alt: "CSE Society logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "CSE Society Portal",
    description: "CSE Society Management System",
    images: ["/logo.png"],
  },
};

interface LayoutProps {
  children: React.ReactNode;
}

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://accounts.google.com" />
        <link rel="preconnect" href="https://www.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://accounts.google.com" />
        <script
          dangerouslySetInnerHTML={{
            __html: "try { var theme = localStorage.getItem('cse-theme'); var hour = new Date().getHours(); var isLight = theme === 'light' || (theme === 'auto' && hour >= 6 && hour < 18); document.documentElement.dataset.theme = isLight ? 'light' : 'dark'; } catch (error) {}",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-slate-950">
        {children}
        <PortalLegalBar />
      </body>
    </html>
  );
}
