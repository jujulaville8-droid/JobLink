import type { Metadata } from "next";
import { Inter, Fraunces } from "next/font/google";
import PrivacyAwareAnalytics from "@/components/PrivacyAwareAnalytics";
import ChunkLoadRecovery from "@/components/ChunkLoadRecovery";
import AuthProvider from "@/components/AuthProvider";
import Navbar from "@/components/Navbar";
import TesterBanner, { testerBannerScript } from "@/components/TesterBanner";
import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";
import SupportButton from "@/components/SupportButton";
import NavigationProgress from "@/components/NavigationProgress";
import { Suspense } from "react";
import "./globals.css";
import "@/components/home/home.css";

// Inter for body and UI. Inter is variable, so 400/500/600/700 are real weights.
// Headings use Fraunces (a real serif with true 500/600/700 weights, loaded below),
// exposed as --font-heading. globals.css no longer points --font-heading at the
// body family; --font-display still resolves to Inter.
const bodyFont = Inter({
  variable: "--font-body",
  subsets: ["latin"],
});

const headingFont = Fraunces({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://joblinkantigua.com"),
  title: {
    default: "JobLink | Jobs in Antigua and Barbuda",
    template: "%s | JobLink",
  },
  description:
    "Antigua and Barbuda's #1 job platform. Browse jobs, apply in minutes, and build your resume for free. Employers post listings and find talent instantly.",
  keywords: [
    "jobs in Antigua",
    "Antigua jobs",
    "Barbuda jobs",
    "job board Antigua",
    "find work Antigua",
    "hiring Antigua",
    "careers Antigua and Barbuda",
    "employment Antigua",
    "JobLink",
  ],
  icons: {
    icon: [{ url: "/favicon.png", type: "image/png" }],
    shortcut: "/favicon.png",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_AG",
    siteName: "JobLink",
    title: "JobLink | Jobs in Antigua and Barbuda",
    description:
      "Antigua and Barbuda's #1 job platform. Browse jobs, apply in minutes, and build your resume for free.",
    url: "https://joblinkantigua.com",
    images: [
      {
        url: "/images/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Find work in Antigua with JobLink",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "JobLink | Jobs in Antigua and Barbuda",
    description:
      "Antigua and Barbuda's #1 job platform. Browse jobs, apply in minutes, and build your resume for free.",
    images: ["/images/og-image.jpg"],
  },
  alternates: {
    canonical: "https://joblinkantigua.com",
    languages: { "en-AG": "https://joblinkantigua.com" },
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AG" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta name="impact-site-verification" content="f3103db6-1ece-4ed4-afbb-e66b3501d3d4" />
        <script dangerouslySetInnerHTML={{ __html: testerBannerScript }} />
      </head>
      <body className={`${bodyFont.variable} ${headingFont.variable} antialiased font-sans`}>
        <AuthProvider>
          <Suspense fallback={null}><NavigationProgress /></Suspense>
          <a href="#main-content" className="skip-link">Skip to main content</a>
          <TesterBanner />
          <Navbar />
          <main id="main-content" tabIndex={-1} className="min-h-screen pb-20 md:pb-0">{children}</main>
          <Footer />
          <BottomNav />
          <SupportButton />
        </AuthProvider>
        <ChunkLoadRecovery />
        <PrivacyAwareAnalytics />
      </body>
    </html>
  );
}
