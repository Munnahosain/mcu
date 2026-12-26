# MCUSTOCK

**MCUSTOCK** is a creative-asset workflow platform for stock contributors and digital creators. It is developed and maintained by **Meraj Hossain**.

## Copyright and proprietary notice

Copyright (c) 2026 Meraj Hossain. All Rights Reserved.

MCUSTOCK is proprietary commercial software. Unless a component is explicitly identified as third-party material and governed by its own license, the source code, product design, interface, documentation, and original project materials are not licensed for copying, modification, redistribution, or commercial reuse.

Public visibility of this repository does not grant permission to use, copy, modify, distribute, or create derivative works from the proprietary materials. See [LICENSE](./LICENSE) for the full terms.

Third-party dependencies, models, and other external materials remain subject to their respective licenses. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

## Development

This is a [Next.js](https://nextjs.org) project.

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Windows desktop app

The Windows desktop shell opens the MCUSTOCK workspace and can embed generated metadata into the original local file. It keeps a backup in the app's user data folder before modifying a file. XMP writing is provided by ExifTool for formats it supports; SVG files use an embedded XMP metadata element.

For local development, start the Next.js server with `npm run dev`, then in a second terminal run `npm run desktop`. The desktop shell loads `http://localhost:3000` when it is not packaged, so changes to the current source and the desktop login bridge are used. Packaged builds use the production site unless `MCUSTOCK_APP_URL` is set. `npm run dist` creates a Windows NSIS installer in `release/`.

To publish a Windows version, update `package.json` and `electron/package.json` to the same version and push its matching tag (for example, `v0.1.27`). Build and publish from a Windows development machine with `npm run release:windows:local`; this does not use GitHub Actions runners, so an Actions billing lock will not stop the build. It requires an authenticated GitHub CLI session (`gh auth login`) and publishes the installer plus `latest.yml` to GitHub Releases. The Actions workflow is available by manual dispatch when GitHub Actions is usable. The marketing site routes Windows downloads through `/download` and resolves the latest Windows installer from the latest GitHub release. Packaged desktop builds check the release feed when they start and offer updates when a newer version is available. The NSIS installer keeps the same app ID and does not offer a different install folder, so installing the downloaded setup upgrades the existing installation.

## Third-party notices

See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for the currently documented third-party licensing information. Individual dependencies may carry additional license obligations; review their upstream license files before redistribution.
