import type { Metadata } from "next";
import "./globals.css";
import { GlobalControlBehavior } from "@/components/ui/GlobalControlBehavior";

export const metadata: Metadata = {
  title: "Design & Retro Raster Studio",
  description:
    "Creative suite featuring Halftone, Dither, ASCII Studio, 3D Icon Studio, and design utilities.",
  openGraph: {
    title: "Design & Retro Raster Studio",
    description:
      "Creative suite featuring Halftone, Dither, ASCII Studio, 3D Icon Studio, and design utilities.",
  },
  icons: {
    icon: "/MCU-LOGO-0.2V-1.png",
    apple: "/MCU-LOGO-0.2V-1.png",
    shortcut: "/MCU-LOGO-0.2V-1.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="scroll-smooth" data-scroll-behavior="smooth">
      <head>
        <script
          id="theme-strategy"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('mcustock_theme') === 'light' ? 'light' : 'dark';
                  var palette = localStorage.getItem('mcustock_theme_palette') || 'emerald';
                  var darkPalette = localStorage.getItem('mcustock_theme_palette_dark') || palette;
                  var lightPalette = localStorage.getItem('mcustock_theme_palette_light') || palette;
                  var allowedPalettes = ['emerald', 'ocean', 'violet', 'sunset', 'rose'];
                  document.documentElement.dataset.themePalette = allowedPalettes.indexOf(palette) >= 0 ? palette : 'emerald';
                  document.documentElement.dataset.themePaletteDark = allowedPalettes.indexOf(darkPalette) >= 0 ? darkPalette : 'emerald';
                  document.documentElement.dataset.themePaletteLight = allowedPalettes.indexOf(lightPalette) >= 0 ? lightPalette : 'emerald';
                  document.documentElement.classList.remove('dark', 'light');
                  document.documentElement.classList.add(theme);
                } catch(e) {
                  document.documentElement.classList.add('dark');
                }
              })();
            `,
          }}
        />
      </head>
      <body className="liquid-site antialiased bg-background text-foreground" suppressHydrationWarning>
        <GlobalControlBehavior />
        {children}
      </body>
    </html>
  );
}
