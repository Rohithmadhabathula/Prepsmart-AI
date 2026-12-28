# PrepSmart AI – Bug fixes and AI model notes
Date: 28 December 2026 | Final-year project

## Bugs addressed
| ID | Module | Change |
|---|---|---|
| PS-01 | Accounts / AI settings | Hosted users cannot enter or read browser provider keys; legacy credentials removed; local demo keys are memory-only and cleared on account change. |
| PS-02 | Job Matcher | Cover letters use the current candidate's supplied information; no made-up achievements or skills. |
| PS-03 | Job Matcher | Education converted to readable text; unsupported phone, links and experience remain blank. Existing resume/profile facts only. |
| PS-04 | GD | Unsubmitted typed contribution included once when the discussion is explicitly finished or its timer expires. |
| PS-05 | JAM | Ordinary uses of “like” are not counted as fillers. Only possible hesitation tokens are counted; delivery statistics are labelled as estimates, not content correctness. |
| PS-06 | PPT / Dashboard | Successful structured, offline and AI-generated decks share one owner-checked progress-recording path. |
| PS-07 | Doom | Offline instructions now name supported administrator-managed Groq/OpenRouter and local Ollama, not retired providers. |
| PS-08 | Admin health | Admin and user readiness share the same provider status; free browser avatars and public job feeds no longer depend on retired keys. |
| PS-09 | Admin history | Announcement saved/deleted actions receive readable labels. |
| PS-10 | Resume Maker | Email-or-phone rule is visible before submission, with inline validation and focus on contact input. |
| PS-11 | Doom | Follow-up guidance uses prior questions; opt-in, account-specific tab history survives refresh, with a clear chat button and module shortcuts. History is removed on account switch/logout. |
| PS-12 | Job Matcher | Copy success only follows a successful clipboard write; rejected copy offers manual copy and an actual job link. No claim of submission; dashboard records only a successfully copied letter. |

## Added features
**FR-01 — Job-specific resume tailoring.** Select Analyze & Tailor Resume from a job. Generate/upload the current resume and verify or paste the actual job description. Review keyword overlap, missing requirements and proposed changes. Select changes and approve to create a separate PDF. The original is unchanged. Recommendations are extractive and do not add qualifications. A zero-match candidate receives gap advice rather than fabricated qualifications. The existing AI wording tool remains available separately. Job-feed descriptions may be incomplete; verify against the employer listing.

**FR-02 — End-of-session answer review.** GD, JAM and mock interview results show the actual candidate words, verdict, explanation, improved example and next step for each captured contribution/answer. Legitimate opinions are distinguished from factual correctness; unknown or unanswerable material is marked insufficient. Reviews are requested after completion only. Backend rejects missing/duplicate indices, invalid verdicts, missing feedback and falsely graded blank answers. Unavailable content reviews never replace the original transcript. JAM content and transcript estimates are separate.

## AI model and service issues (not treated as application bugs)
No error in the tracked 12 findings was conclusively attributed to an AI model. In particular, invented cover-letter numbers and retired-provider messaging were application code, not AI hallucinations.

| Issue | What happens | Status |
|---|---|---|
| Groq/OpenRouter unavailable, invalid credentials, rate limit or timeout | Cloud generation, chat and final content review can be unavailable | Provider-failure fixtures reproduced; error/fallback handling tested. Administrator must configure and verify their real provider. |
| Model returns malformed JSON, missing or duplicated answer feedback | Report cannot be trusted | Structured validation rejects it; user keeps captured transcript and sees an unavailable state. |
| Model gives an inaccurate factual verdict or unsupported correction | A language model may be wrong even when its response meets the schema | Review is labelled an AI coaching estimate, not an authoritative answer key. Actual model quality requires live testing. |
| Speech recognition misses or mishears words | The model can only grade the text captured | Browser/device speech recognition and Whisper availability may vary. Check transcript before trusting review. No captured speech is not a model correctness error. |
| Browser voice, camera, gaze or avatar quality | Delivery estimates and speech depend on hardware/browser | Test fixtures validate the workflow, not accuracy with every real device. Paid cloud avatar services remain disabled. |

Doom now has context-aware fallback and optional history. True token streaming and automatic personal-profile coaching from the CareerPilot reference are not implemented in this update; the existing JSON-based model interface is retained.

## Verification
The targeted browser suite uses fresh test accounts, simulated media and controlled job/provider replies. All 12 tracked findings passed and the two new-feature workflows were exercised. The tailored PDF was generated by the real local PDF endpoint and verified as selectable text with only supplied facts. Structured API tests check correct, partial, incorrect and skipped answers, legitimate opinions, no speech, malformed outputs, outage, and restricted access. No real job application was sent. Verify actual AI-provider quality, real audio/video devices, live job portals and deployment after configuring the production environment. The tests cannot certify that all future or unreported bugs are absent.

Run:
- `python tests/qa_fix_api.py`
- `CHROME_PATH=/path/to/chromium python tests/qa_fix_browser.py`
- `node tests/workflows.cjs`
- Existing Python and browser regressions under `tests/`.

The main project and production deployment are not changed by preparing this branch.
