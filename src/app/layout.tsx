import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Squat Form Analyzer",
  description:
    "Upload a side-view squat video and get rep-by-rep biomechanics feedback. " +
    "Runs entirely in your browser — your video never leaves your device.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased dark:bg-neutral-950 dark:text-neutral-50">
        {children}
      </body>
    </html>
  );
}
