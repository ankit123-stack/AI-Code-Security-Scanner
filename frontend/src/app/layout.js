import { Geist, Geist_Mono } from "next/font/google";
import Navbar from "@/components/Navbar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "SentinelScan — AI Code Security Scanner",
  description:
    "Developer-focused static analysis and AI remediation platform powered by Semgrep and PostgreSQL.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark`}
    >
      <body className="flex min-h-screen flex-col bg-[#070b14] text-slate-200 antialiased">
        <Navbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
        <footer className="border-t border-slate-800/70 py-5 text-center text-xs text-slate-500">
          SentinelScan · Semgrep + AI Security Remediation Platform
        </footer>
      </body>
    </html>
  );
}
