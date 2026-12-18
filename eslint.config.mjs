import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx,js,jsx,mjs}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/prefer-as-const": "warn",
      "prefer-const": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/rules-of-hooks": "warn",
      "react-hooks/exhaustive-deps": "warn",
      "@next/next/no-html-link-for-pages": "warn",
      "@next/next/no-img-element": "warn",
      "@next/next/no-sync-scripts": "warn",
    },
  },
  {
    files: [
      "src/components/MotionStudio/**/*.{ts,tsx}",
      "src/components/IconStudio/**/*.{ts,tsx}",
      "src/components/GridStudio/**/*.{ts,tsx}",
      "src/components/KnitStudio/**/*.{ts,tsx}",
      "src/components/pattern-maker/components/{PropertiesPanel,Header}.tsx",
      "src/components/pattern-maker/PatternMakerApp.tsx",
      "src/components/dashboard/{StudioShell,StudioControls,PatternView,InflateView,LogoGridView,LockupView,GridMakerView,GridRevealView,IconAuditView,ExportKitView,GuidelinesView,BentoBuilder,TypeboxInspector,TypeboxDesignPanel,TradingStudio}.tsx",
      "src/app/splitter/page.tsx",
      "src/components/{ImageTracePanel,IconSlicePanel,WorkspaceToolbar}.tsx",
      "src/components/presentation/StrokeControls.tsx",
      "src/app/dashboard/{ascii,prompts}/page.tsx",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/components/ui/Icon",
              message: "Use single-colour stroke icons from @/components/ui/kit-icons in studio panels (see docs/ui-rules.md).",
            },
            {
              name: "@/components/ui/icon",
              message: "Use single-colour stroke icons from @/components/ui/kit-icons in studio panels (see docs/ui-rules.md).",
            },
            {
              name: "@/components/ui/icon-compat",
              message: "Use single-colour stroke icons from @/components/ui/kit-icons in studio panels (see docs/ui-rules.md).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "public/**",
    "apps/**",
    "scratch/photocraft-source/dist/**",
    "scratch/photocraft-source/target/**",
  ]),
]);

export default eslintConfig;
