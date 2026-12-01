import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Issue Finder — AI-powered repository review",
  description:
    "Scan GitHub repositories for potential bugs, security gaps, and code-quality issues.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
