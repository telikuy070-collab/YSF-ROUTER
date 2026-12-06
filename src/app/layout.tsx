import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { AuthGate } from "@/components/AuthGate";
import { AppNavigation } from "@/components/AppNavigation";
import { SWRegister } from "@/components/SWRegister";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#07110d",
};

export const metadata: Metadata = {
  title: "YSF Router — центр спроса",
  description: "Внутренний центр спроса: лиды, контакты, геолокация и источники.",
  manifest: `${basePath}/manifest.webmanifest`,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "YSF Router",
  },
  icons: {
    icon: [
      { url: `${basePath}/icon.svg`, type: "image/svg+xml" },
      { url: `${basePath}/favicon-32.png`, sizes: "32x32", type: "image/png" },
    ],
    apple: `${basePath}/apple-touch-icon.png`,
  },
  openGraph: {
    title: "YSF Router — центр спроса",
    description: "Внутренний центр спроса: лиды, контакты, геолокация и источники.",
    images: [{ url: `${basePath}/og-image.png`, width: 1200, height: 630 }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "YSF Router — центр спроса",
    description: "Внутренний центр спроса: лиды, контакты, геолокация и источники.",
    images: [`${basePath}/og-image.png`],
  },
};

export default function RootLayout({ children }: React.PropsWithChildren) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="flex min-h-full flex-col pb-20 md:pb-0">
        <Providers>
          <AuthGate>
            <AppNavigation />
            <div className="flex flex-1 flex-col">{children}</div>
          </AuthGate>
        </Providers>
        <SWRegister />
      </body>
    </html>
  );
}
