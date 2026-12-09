import DesktopTitleBar from "@/components/DesktopTitleBar";
import DesktopUpdateCenter from "@/components/DesktopUpdateCenter";
import type { Metadata } from "next";
import "./globals.css";
import "@/video-generator/theme.css";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { GlobalControlBehavior } from "@/components/ui/GlobalControlBehavior";

export const metadata: Metadata = {
  title: "MCUSTOCK AI — Creative Studio",
  description: "MCUSTOCK AI creative workspace for metadata, image editing, vector design, and exports.",
  openGraph: {
    title: "MCUSTOCK AI — Creative Studio",
    description: "MCUSTOCK AI creative workspace for metadata, image editing, vector design, and exports.",
  },
  icons: {
    icon: "/mcu-icon-192.png",
    apple: "/mcu-icon-192.png",
    shortcut: "/mcu-icon-192.png",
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
                  if (localStorage.getItem('mcustock_theme_mode') === 'system' && localStorage.getItem('mcustock_theme_mode_theme') === localStorage.getItem('mcustock_theme')) {
                    theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
                    localStorage.setItem('mcustock_theme', theme);
                    localStorage.setItem('mcustock_theme_mode_theme', theme);
                  }
                  var iconSet = localStorage.getItem('mcustock_icon_set');
                  document.documentElement.dataset.iconSet = ['mono', 'solid', 'sharp'].indexOf(iconSet) >= 0 ? iconSet : 'two-tone';
                  var palette = localStorage.getItem('mcustock_theme_palette') || 'emerald';
                  var darkPalette = localStorage.getItem('mcustock_theme_palette_dark') || palette;
                  var lightPalette = localStorage.getItem('mcustock_theme_palette_light') || palette;
                  var allowedPalettes = ['emerald', 'ocean', 'violet', 'sunset', 'rose', 'cobalt', 'amber', 'nordic', 'teal', 'mono'];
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
        <DesktopTitleBar />
        <DesktopUpdateCenter />
        {children}
        {/* The collector script only exists on Vercel, not in local or desktop builds. */}
        {process.env.VERCEL ? <SpeedInsights /> : null}
      </body>
    </html>
  );
}
