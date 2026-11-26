import type { Metadata } from "next";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { SessionProvider } from "@/lib/auth/session-context";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Eislett Newsletters",
  description: "Admin console for Eislett Technologies newsletters.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${sourceSans.variable} h-full antialiased`}
    >
      <body className="page-shell min-h-full">
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
