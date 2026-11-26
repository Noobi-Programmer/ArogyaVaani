import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Lexend, Noto_Sans_Tamil } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend" });
const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-tamil",
});

export const metadata: Metadata = {
  title: "ArogyaVaani",
  description: "Accessible Vernacular Healthcare",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${lexend.variable} ${notoTamil.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
