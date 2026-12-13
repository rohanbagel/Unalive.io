import type { Metadata, Viewport } from "next";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "unalive.io",
  description: "Move. Aim. Everyone fires at zero. A portrait-first browser arena.",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#F2CB55" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
