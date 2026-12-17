# PrepSmart AI: stabilization, Doom and responsive interface

This cumulative patch preserves existing module engines, data keys and repository assets. It includes the initial stabilization and Doom update plus the approved landing-page layout, keyboard navigation, sign-in presentation, blue/white dashboard shell and responsive chat launcher. Existing dark practice-session/media controls remain intact to preserve readability.

## Deployment
- The public frontend previously configured only the health function; the new Python WSGI entry point routes existing /api endpoints to the Flask app, including presentation, interview, GD, resume, jobs, voice, and Doom. Local python server.py remains supported.
- Verify on a Vercel **preview deployment**: /api/health, /api/ppt/status and /api/keys/status should return JSON, not index.html. Verify POST /api/doom/chat and /api/ppt/generate. Vercel's function duration and request-size limits apply; a 15MB upload supported locally may exceed hosted limits.
- For fully generated answers on Vercel, select a supported provider in API Keys with an authorized key or set a server environment variable (GEMINI_API_KEY, GROQ_API_KEY, OPENAI_API_KEY, OPENROUTER_API_KEY) in the Vercel project and redeploy. Do not commit keys. Hosted request-supplied custom endpoints and local Ollama are disallowed; laptop Ollama is only for local execution.
- Use provider-side budget/quota controls, deployment protection and API rate limits before exposing owner-funded cloud APIs publicly. Browser-local account access is not server authentication. Existing local passwords are not encrypted or synchronized. Never use a real reused password in this demo.
- Existing D-ID / HeyGen and ElevenLabs credentials must be configured separately by the owner. Voice availability and pitch vary by device/provider; only installed browser voices have a Web Speech pitch control. Live avatar voices depend on the configured provider.
- Doom provides education/app-support answers through the configured model. The built-in guidance is explicitly labeled when a provider is unavailable; no fabricated AI score.
- If an existing local account used a password shorter than six characters, it must be reset/migrated before it can sign in after the validation change.

## Tests
Run node tests/regressions.cjs; run node --check on each JavaScript file and python -m py_compile on the Python files. Preview-test all modules at mobile, tablet, and desktop widths with real camera and microphone access; verify no face, device disconnect, voice selection, and presentation mock wrap-around. Compare AI image relevance and question variation using genuine cloud credentials. Do not merge the preview solely on the basis of syntax tests.

## Interface notes
- The public landing page follows the approved split hero, six tools, three alternating feature rows, three steps, three audience scenarios, three access options, six FAQ disclosures, closing CTA and footer. The scenarios and plan availability are explicitly labeled because no verified testimonials or paid prices were provided.
- The hero's browser frame is an illustrative workspace preview, not a real session or screenshot of live user progress. The original white chat-bubble mark is used for Doom.
- Host Grotesk and Font Awesome load from the existing external font/icon infrastructure; system fonts are the fallback. Main navigation, dashboard and auth have the new palette. Practice-module internals remain dark where they use media controls.
- Removed prefilled personal sign-in information. Account security remains a browser-local prototype; production account authentication is a separate requirement.

## Verification status
- All top-level JS files pass `node --check`; Python files pass compileall.
- `node tests/regressions.cjs` and `node tests/interface-static.cjs` passed. Verified unique HTML IDs, local script/stylesheet links, landing anchors and required section counts. Base text/action color ratios: dark text on white 16.43:1; secondary on white 9.00:1; muted on white 6.29:1; light on inverse 18.08:1; light on blue 5.05:1. These are token-level calculations, not a rendered accessibility audit or APCA conformance.
- Automated browser smoke tests and screenshots are included in `tests/interface.cjs`, but the workspace browser binary was missing; no rendered desktop/mobile or live provider/device test has been completed. On a machine with Node and Chromium, install Playwright in the project (`npm install --no-save playwright` then `npx playwright install chromium`), start a static preview (`python -m http.server 8765`), and run `node tests/interface.cjs` with `CHROME_PATH` set to the installed Chromium executable if needed. Optionally set `PS_SCREENSHOT_DIR=previews` to capture the desktop and mobile designs. The API is stubbed in that test; use a separate Vercel preview and authorized cloud credentials for real backend testing.
- GitHub branch creation returned HTTP 403 (Resource not accessible by integration), so this is a local commit and patch only; neither remote main nor Vercel production was changed. Apply to a new branch and test before merging.
