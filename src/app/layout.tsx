import type { Metadata, Viewport } from "next";
import { Figtree, Fraunces, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// Warm pairing: a soft serif for headlines, a friendly humanist sans for reading.
const display = Fraunces({ variable: "--font-display-face", subsets: ["latin"], axes: ["SOFT", "opsz"] });
const sans = Figtree({ variable: "--font-sans-face", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Ghost Job Detector — is this job real?",
  description:
    "Paste a job posting or a Greenhouse, Lever or Ashby link to check it for scam warning signs and ghost-job patterns, with a plain-English reason for every flag.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf6ee" },
    { media: "(prefers-color-scheme: dark)", color: "#221d19" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable} ${mono.variable} antialiased`}>{children}</body>
    </html>
  );
}
