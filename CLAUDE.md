# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

케어캠 (CareCam): a free body-cam PWA for care workers (요양보호사), also wrapped with Capacitor as Android/iOS apps (`android/`, `ios/`, appId `com.mclavis.carecam`). Vanilla TypeScript + Vite, no UI framework. UI text, comments, and docs are in Korean — keep it that way.

Core privacy rule: video, audio, and analysis data stay on the device (IndexedDB / app-private files). Supabase is used only for login and the member count. Do not add code that sends recordings or analysis results over the network (`public/sw.js` only caches GET requests).

## Commands

```bash
npm run dev            # Vite dev server, http://localhost:5173 (no .env.production → runs in device-only mode, no auth)
npm run build          # tsc --noEmit && vite build → dist/
npm run typecheck
npm test               # vitest, tests/unit/**/*.test.ts (node environment)
npx vitest run tests/unit/engine.test.ts      # single file
npx vitest run -t "masks the local part"      # single test by name
npm run test:e2e       # Playwright; starts two vite servers itself
npx playwright test --project=local           # record/fontsize specs, Supabase disabled (port 5173)
npx playwright test --project=auth            # auth spec against a fake Supabase URL (port 5174, network mocked)
npm run docs:patterns  # regenerate docs/patterns/** from src/patterns/**
npm run build && npx cap sync                 # then `npx cap open android|ios`
```

Playwright uses a Pixel 7 profile with a fake camera and mic. Set `CHROMIUM_PATH` to point at a specific Chromium binary.

CI (`.github/workflows/android.yml`) runs `npm ci && npm test && npm run build && npx cap sync android`, then Gradle `assembleDebug` (plus a signed release build when keystore secrets exist). `VERSION_NAME` and `VERSION_CODE` env vars feed `android/app/build.gradle`. `ios.yml` does an unsigned simulator build.

## Architecture

**Entry / routing** — `src/main.ts` handles auth gating (`src/auth/auth.ts`, Supabase; auth is disabled when `VITE_SUPABASE_URL` is empty). It then mounts four hash-routed screens from `src/ui/*Screen.ts`: record `#/`, library, report, settings. Screens are mounted once and only hidden or shown, so the camera preview keeps running while the user is on another tab. Each screen exposes `refresh()`. An hourly `housekeeping()` runs `recoverUnfinished()` and `runRetention()`.

**Recording** — two implementations of the `Recorder` interface in `src/recorder/`. `src/ui/recordScreen.ts` picks one via `supportsBackgroundRecording()` in `src/native/platform.ts`:
- `SessionRecorder` (web / iOS): `MediaRecorder` starts a new standalone file every `SEGMENT_MS` (5 min) and writes 10-second chunks to IndexedDB `chunks`. When a segment finalizes, its chunks are merged into `blobs`. `recoverUnfinished()` rebuilds segments after a crash.
- `NativeSessionRecorder` (Android): recording happens in a native foreground service (`android/app/src/main/java/com/mclavis/carecam/RecordingService.java`, exposed via `BackgroundRecorderPlugin`, TS wrapper `src/native/backgroundRecorder.ts`). The TS side only syncs status and imports finished mp4 segments (`storage/nativeVideoStore.ts`, segment `source: 'native'` + `path`). Motion summaries come from `MotionSummarizer.java`.

**Analysis pipeline** — `src/sensors/*Sampler.ts` (motion, audio with MediaPipe YAMNet, video with MediaPipe Pose at 1 fps) produce one `FeatureSample` per second. `AnalysisEngine` (`src/analysis/engine.ts`) has no storage dependency. It keeps a sliding window, runs every realtime pattern with per-pattern cooldown, emits `DetectedEvent`s, and rolls samples into per-minute `MinuteBucket`s. Minute buckets outlive videos and feed `analysis/monthlyReport.ts` (30/60/90-day reports, aggregate patterns). MediaPipe models load from CDN, and recording continues if they fail.

**Patterns** — `src/patterns/{caregiver,resident}/*.ts`. Each file defines one `RealtimePattern` (`detect(ctx)`) or `AggregatePattern` (`evaluate(input)`), with metadata (description, thresholds, rationale, limitations, guidance). Types are in `patterns/types.ts` and shared helpers in `patterns/helpers.ts`. To add a pattern:
1. Create the file.
2. Register it in `src/patterns/index.ts` (`PATTERNS`).
3. Run `npm run docs:patterns`.

`tests/unit/docs.test.ts` fails if `docs/patterns/**` is out of sync with the definitions. Resident patterns never identify individuals: they are aggregated by time of day and weekday only.

**Storage** — `src/storage/db.ts` holds the `idb` schema with stores `sessions`, `segments`, `blobs`, `chunks`, `events`, `minutes`, `kv`. Retention (`storage/retention.ts`) deletes videos older than the user's 1–7 day setting, except `protected` segments. Analysis records are kept for 90 days. Settings live in `kv` (`storage/settings.ts`).

## Config notes

- `.env.production` holds the public Supabase URL and publishable key. It is baked into web and app builds and is not read by `npm run dev`. Env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_PUBLIC_WEB_URL`. Never commit `service_role` or `sb_secret_` keys.
- `supabase/schema.sql` (member-count and account-deletion functions) and `supabase/email-templates/` are applied manually in the Supabase dashboard. The password reset flow depends on `{{ .Token }}` in the reset template (OTP code entered in-app). README covers the Kakao login setup.
- `vite.config.ts` uses `base: './'` so the build works under any path. Deployed on Vercel (`vercel.json` sets the build and the camera/mic/sensor permission headers) at https://carecam-mclavis.vercel.app; every push to `main` deploys.
- Bump `CACHE` in `public/sw.js` when cached app-shell behavior must be invalidated.
- `docs/store/` holds the Play Store and App Store submission guides. `docs/manuals/vista-m10/` is a separate, unrelated product manual (MClavis VISTA-M10, HTML → PDF via `build.js`), not part of the app build.
