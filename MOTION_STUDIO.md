# Motion Studio

## Current architecture

- `/dashboard/svg-motion` is the AI/code-to-video workspace. It calls the authenticated `/api/motion-studio/generate` route, which reuses the existing provider/key-pool and credit services and returns HTML plus a structured project manifest.
- Generated HTML runs in a sandboxed iframe with a restrictive Content Security Policy. The preview bridge supports deterministic `window.seek(seconds)`, reports runtime/console/CSP errors, and captures requested frames without exposing the app's cookies or filesystem.
- Video frames are rendered in the browser at the selected output pixel ratio. MP4/MOV encoding uses the existing FFmpeg WASM package; those conversions reset output timestamps to the chosen FPS and frame count.
- Project library and render queue records use the existing IndexedDB `safeStorage` helper. Completed local outputs, analysis, settings, and source provenance remain in that browser profile. Project JSON can also be downloaded and reopened.
- Uploading a completed output to S3 is an explicit user action. It uses the existing authenticated presigned upload service and the `exports` folder; it can incur the configured storage charges.
- `/dashboard/svg-motion-studio` mounts the existing SVG editor. It is linked from the AI Motion Studio and is not a second SVG implementation.

## Deployment boundary

There is no Redis/BullMQ service or dedicated Chromium render worker configured in this repository. The current queue is a sequential **local browser queue**, not a cloud job service. Rendering requires the workspace to remain open and visible. If the page closes during a render, the persisted job is marked interrupted on the next load. Do not deploy this as a background Vercel render job.

To add cloud rendering, deploy a worker service that accepts the structured manifest, runs an isolated Chromium renderer with network and resource limits, encodes and validates frames, writes outputs to configured S3, and exposes authenticated enqueue/status/cancel endpoints. The app does not currently read a worker URL or secret, so setting such environment variables alone does not enable cloud rendering. S3 upload uses the existing Admin storage configuration; no new API key is placed in browser code.

## Limits of production checks

The quality analyzer decodes sampled frames and reports dimensions, measured duration, output MIME type, bitrate estimate, sampled black/near-duplicate frames, brightness jumps, and first/last perceptual similarity. The similarity check compares completed outputs in the local queue only. These checks do not prove stock acceptance, global originality, or a seamless loop. The originality record stores the prompt, source, provider/model, generation date, seed, reference asset names, export settings, and SHA-256 of the rendered file.
