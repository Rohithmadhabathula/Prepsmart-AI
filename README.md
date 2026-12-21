# PrepSmart AI - Autonomous Career & Communication Suite

PrepSmart AI is an end-to-end autonomous preparation suite designed to help students, campus candidates, and job seekers master critical professional communication skills.

## 🚀 Key Modules & Capabilities
1. **AI PPT Generation & Slide Coach**: Generates multi-slide presentation decks with PptxGenJS and binary `.pptx` export.
2. **Realistic Voice Mock Interviewer**: Offers multi-track mock interviews (HR, Technical, Behavioural, Project, Pressure) with speech analysis and avatar animation.
3. **Multi-Agent Group Discussion (GD) Simulator**: 4 distinct AI agents (Aarav, Priya, Vikram, Ananya) engaging in realistic group discussion rounds.
4. **JAM (Just A Minute) 60-Second Challenge**: Real-time impromptu speaking challenge with live audio and speech analysis.
5. **ATS Resume Scanner & AI-Free Humanizer**: Scans resumes against job descriptions, highlights missing keywords, and optimizes bullet points using the STAR method.
6. **Intelligent Job Matcher**: Tailored job portal integration with 1-click application auto-fill.

## 🛠️ Tech Stack
- **Frontend**: HTML5, CSS3, Modern JavaScript (Vanilla ES6+), PptxGenJS, Web Speech API, MediaStream API
- **Backend / API**: Python 3.12, Flask, Vercel Serverless Functions (`/api/health`)
- **Deployment**: Vercel & GitHub CI/CD

## 💻 Local Development
1. Clone this repository.
2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Run the development server:
   ```bash
   python server.py
   ```
4. Open `http://127.0.0.1:5050` in your web browser.

## 🌐 Deploying to Vercel
This project is configured with `vercel.json` for one-click deployment directly from your GitHub repository.

## Free-only mode (2.2)
- Hosted language tasks: Groq GPT-OSS 120B, then 20B; optional independently configured OpenRouter GPT-OSS 120B `:free`. Use only non-billed/free-plan accounts. Local development can use Ollama/Qwen2.5; Vercel cannot access your laptop's Ollama.
- The browser draws and animates its own illustrated avatar and uses device speech synthesis. This is approximate talking animation, not photorealistic or phoneme-accurate lip sync. Speech recognition depends on browser support; optional Groq Whisper Turbo transcription still uses free-plan quotas.
- D-ID, HeyGen, ElevenLabs, paid job aggregators and paid image searches are disabled. Public job feeds and Openverse/Wikimedia can be unavailable; job matching is observed keyword overlap, not hiring probability.
- Do not change DATABASE_URL, account data or age rules. Remove unused paid-provider credentials only after the free release is verified. Do not enable billing or auto top-ups on external free accounts.
- Tests: `python tests/free_benchmark.py` and `node tests/pitch-benchmark.cjs` measure synthetic fixtures, not real-world LLM, speech recognition, gaze, ATS or hiring accuracy. Browser and API regressions use controlled fixtures and do not spend API quota.
