import type { Metadata, Viewport } from "next";
import { Anton, Bricolage_Grotesque } from "next/font/google";
import { APP_STORE_ID } from "@/lib/appStore";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["500", "700", "800"],
});
const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });

const DESCRIPTION =
  "Apex records your hike, flies you back over it in 3D, and ranks it against every trail you've done.";

const TITLE = "Apex: rank every trail you climb";
// The link preview card. Source and re-render steps: og/og-card.html.
const OG_IMAGE = {
  url: "/og-home.png",
  width: 1200,
  height: 630,
  alt: "Apex: rank every trail you climb. The rankings screen in a phone over Mount Rainier.",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.hikeapex.com"),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Apex",
    locale: "en_US",
    type: "website",
    images: [OG_IMAGE],
  },
  // Safari on iPhone shows an "Open / Get" banner for Apex at the top of every page.
  itunes: { appId: APP_STORE_ID },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE] },
};

export const viewport: Viewport = {
  themeColor: "#F5F1E8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${anton.variable} antialiased`}
    >
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
        <link rel="manifest" href="/site.webmanifest" />
        {/* General Sans from Fontshare (ITF Free Font License, free for commercial use). */}
        <link href="https://api.fontshare.com" rel="preconnect" />
        <link
          href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="grain min-h-full overflow-x-clip">{children}</body>
    </html>
  );
}
