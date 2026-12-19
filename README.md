# Ragdoll Hit (personal site)

Private repo. `index.html` is the game page, `editor.html` the level editor, `assets/` the game files, `sw.js` the offline service worker.

## Run locally
    python3 -m http.server 8000     # then open http://localhost:8000/

## Host it (needs https for offline mode)
- Cloudflare Pages or Netlify: connect this repo, no build command, publish directory = `/`.
- GitHub Pages works on private repos only with a paid GitHub plan.
- Pages sites are public URLs even when the repo is private. Share the link only with people you trust.

## Online levels
Firebase config is at the top of `DEV/src/rhonline.js`. Rules: `DEV/firebase.rules` (see `FIREBASE_SETUP.txt`). Restrict the API key to your site's domain in Google Cloud Console.

## Rebuild after editing DEV/src
    python3 DEV/tools/build.py
Notes: `DEV/NOTES.md`.
