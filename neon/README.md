# BailaCue on Neon (branch `develop`, test only)

Neon project `dance-video-library` (`holy-butterfly-01467299`), branch `develop`.
Test site: https://develop--bailacue.netlify.app

## What moved

- Library content, public metadata edits, labels and admin publishing: Neon Data API.
- Admin sign-in: Neon Auth.
- `web/neon-compat.mjs` (served at `/neon/*`) answers the calls the app used to send to Supabase.
- Access rules and functions: `access.sql`.

## Needed once

Create your login in the Neon Console (Auth, branch `develop`), then run `link-admin.sql`
with your email. New logins are not made admin automatically.

## Not moved

- Uploading videos to R2 and the saved Google Drive connection (Supabase edge functions). They need a
  Supabase login, so they do not work from the test site.
- R2 video playback is passed on to the Supabase function, so it only knows videos already in Supabase.
- iPad processor: still uses Supabase.
