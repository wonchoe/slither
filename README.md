<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/bundled/neon_snake_3d

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## World presets (map size, zoom, orb density)

Game world tuning is centralized in [src/shared/gameConfig.ts](src/shared/gameConfig.ts).

- Available presets: `small`, `medium`, `large`
- Active preset: `ACTIVE_WORLD_PRESET`

Change this line to switch setup quickly:

`export const ACTIVE_WORLD_PRESET: WorldPresetKey = 'medium';`

Each preset controls:

- world size
- orb density and max orb count
- min/max zoom and zoom step

## Nickname & security

- Nickname is sanitized both client-side and server-side in [src/shared/security.ts](src/shared/security.ts).
- Dangerous symbols and control characters are removed; length is constrained.
- Avatar URL is accepted only for `http/https`.

## Future Laravel auth integration

The client is ready to hydrate identity from:

`window.__LARAVEL_AUTH_USER__ = { id, nickname|name, avatar|avatarUrl }`

When present, join payload includes this identity and the UI locks nickname editing.
