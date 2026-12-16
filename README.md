# WorldPulse — Daily Causal World Graph

**WorldPulse** is a 100% free-tier web application that ingests global macroeconomic and geopolitical news every day, extracts structured cause-and-effect relationships with Gemini, stores the evolving graph in a versioned static JSON file (`public/data/graph.json`), and visualizes it as an interactive force-directed causal network.

- **Live (Netlify):** https://worldpulse-news-z6g3.netlify.app/
- **Live (GitHub Pages):** https://pcbzmani.github.io/worldpulse/
- **Author:** [Manikandan Muthiah](https://manikandanmuthiah.com/)

## Architecture

- **Zero-cost storage:** All graph state lives in [`public/data/graph.json`](public/data/graph.json) — versioned directly in Git.
- **Daily pipeline (`pipeline/evolve.py`):** Fetches free global RSS feeds (`feedparser`), batches recent headlines into a single structured-output call via `google-genai` + `pydantic`, performs entity resolution, and merges causal evidence idempotently.
- **Automation (`.github/workflows/daily-evolve.yml`):** Runs daily at **06:00 UTC**, commits the updated `public/data/graph.json` to `main`, and deploys the static site to GitHub Pages.
- **Frontend (`src/`):** React + Vite + Tailwind CSS + `react-force-graph-2d` + `lucide-react`.

## Local Development

### 1. Run the Frontend
```bash
npm install
npm run dev
```

### 2. Run the Daily News Pipeline
```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r pipeline/requirements.txt

# Test RSS ingestion without calling Gemini
python pipeline/evolve.py --skip-llm

# Run full extraction (requires a free Gemini API key)
export GEMINI_API_KEY="your_key_here"
python pipeline/evolve.py
```

## Free-Tier Deployment

### GitHub Pages (Included)
1. Push this repository to GitHub.
2. Add your free Gemini API key under **Settings → Secrets and variables → Actions → New repository secret** named `GEMINI_API_KEY`.
3. Under **Settings → Pages**, set **Source** to **GitHub Actions**.
4. Trigger **WorldPulse Daily News & Deploy** manually or wait for the 06:00 UTC cron run.

### Netlify (Optional)
Connect the repository directly to Netlify — [`netlify.toml`](netlify.toml) is preconfigured with the build command (`npm run build`), publish directory (`dist`), SPA fallback, security headers, and short-TTL caching for `/data/graph.json`. Every daily commit to `main` triggers an automatic redeploy.
