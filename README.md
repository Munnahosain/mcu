This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Windows desktop app

The Windows desktop shell opens the MCUSTOCK workspace and can embed generated metadata into the original local file. It keeps a backup in the app's user data folder before modifying a file. XMP writing is provided by ExifTool for formats it supports; SVG files use an embedded XMP metadata element.

For local development, start the Next.js server with `npm run dev`, then in a second terminal run `npm run desktop`. The desktop shell loads `http://localhost:3000` when it is not packaged, so changes to the current source and the desktop login bridge are used. Packaged builds use the production site unless `MCUSTOCK_APP_URL` is set. `npm run dist` creates a Windows NSIS installer in `release/`.

To publish a version, update the version in both `package.json` and `electron/package.json` to the same value, push the matching tag (`v0.1.2` for the currently prepared build), and let the `Release Windows app` workflow build and publish the installer and update feed to GitHub Releases. The marketing site routes Windows downloads through `/download` and resolves the latest Windows installer from the latest GitHub release. Packaged desktop builds check the release feed and offer to open that website when a newer version is available. The NSIS installer keeps the same app ID and does not offer a different install folder, so installing the downloaded setup upgrades the existing installation.
