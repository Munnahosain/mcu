# Map Studio (Data Studio > Map)

Vite + React source for the embedded Map Studio. The Next app serves the build at `/map-studio/`.

    cd apps/map-studio
    npm install --legacy-peer-deps
    npm run build      # writes index.html + assets/ into ../../public/map-studio

Static data (`data/places.geojson`, `studio-assets/`, `maplibre-gl-worker.mjs`) lives in `public/map-studio` and is not touched by the build.
