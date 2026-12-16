#!/usr/bin/env python3
"""WorldPulse Daily Causal World Graph Pipeline.

Fetches global macroeconomic, market, and geopolitical RSS headlines, extracts
structured cause-and-effect relationships via the Gemini API (free tier),
resolves entities against the existing canonical graph, and merges updates
idempotently into ``public/data/graph.json``.
"""

from __future__ import annotations

import argparse
import difflib
import html
import json
import logging
import os
import re
import sys
import time
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse, urlunparse

import feedparser
from pydantic import BaseModel, Field

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%SZ",
)
logger = logging.getLogger("worldpulse.evolve")

DEFAULT_GRAPH_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "graph.json"
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
FALLBACK_MODELS: list[str] = [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-3-flash-preview",
]

# Free, reliable global business, macro, markets, and geopolitical RSS feeds
RSS_FEEDS: list[tuple[str, str]] = [
    ("BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml"),
    ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    (
        "CNBC World",
        "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362",
    ),
    (
        "CNBC Economy",
        "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258",
    ),
    (
        "CNBC Markets",
        "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20409666",
    ),
    ("MarketWatch Top Stories", "https://feeds.content.dowjones.io/public/rss/mw_topstories"),
    ("Yahoo Finance", "https://finance.yahoo.com/news/rssindex"),
    ("The Guardian Business", "https://www.theguardian.com/uk/business/rss"),
    ("Al Jazeera Economy", "https://www.aljazeera.com/xml/rss/all.xml"),
    (
        "Google News Business",
        "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en",
    ),
    (
        "Google News World",
        "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en",
    ),
]

CategoryType = Literal[
    "Policy",
    "Macro",
    "Commodity",
    "Currency",
    "Equities",
    "Geopolitics",
]

RelationType = Literal[
    "DRIVES",
    "INVERSELY_IMPACTS",
    "DISRUPTS",
    "SUPPORTS",
    "PRESSURES",
]

# Deterministic canonical alias map to keep core macro entities tightly unified
ENTITY_ALIASES: dict[str, str] = {
    "fed_rate": "fed_interest_rate",
    "fed_rates": "fed_interest_rate",
    "federal_reserve_rate": "fed_interest_rate",
    "federal_reserve_interest_rate": "fed_interest_rate",
    "fomc_rate": "fed_interest_rate",
    "us_interest_rates": "fed_interest_rate",
    "gold": "gold_price",
    "spot_gold": "gold_price",
    "gold_prices": "gold_price",
    "bullion": "gold_price",
    "xau": "gold_price",
    "dxy": "us_dollar_index",
    "us_dollar": "us_dollar_index",
    "dollar_index": "us_dollar_index",
    "greenback": "us_dollar_index",
    "inflation": "us_inflation",
    "cpi": "us_inflation",
    "us_cpi": "us_inflation",
    "core_cpi": "us_inflation",
    "core_inflation": "us_inflation",
    "oil": "crude_oil",
    "oil_price": "crude_oil",
    "oil_prices": "crude_oil",
    "brent_crude": "crude_oil",
    "wti_crude": "crude_oil",
    "nasdaq": "tech_stocks",
    "us_tech_stocks": "tech_stocks",
    "big_tech": "tech_stocks",
    "technology_stocks": "tech_stocks",
    "treasury_yields": "us_treasury_yields",
    "us_10y_yield": "us_treasury_yields",
    "10y_treasury_yields": "us_treasury_yields",
    "us_bond_yields": "us_treasury_yields",
    "tariffs": "global_trade_tariffs",
    "us_tariffs": "global_trade_tariffs",
    "trade_tariffs": "global_trade_tariffs",
    "middle_east_conflict": "middle_east_tensions",
    "red_sea_tensions": "middle_east_tensions",
    "china_stimulus": "china_fiscal_stimulus",
    "beijing_stimulus": "china_fiscal_stimulus",
    "copper": "copper_prices",
    "lme_copper": "copper_prices",
    "boj_rate": "boj_policy_rate",
    "bank_of_japan_rate": "boj_policy_rate",
    "yen": "japanese_yen",
    "usdjpy": "japanese_yen",
    "jpy": "japanese_yen",
    "em_stocks": "emerging_market_equities",
    "emerging_markets": "emerging_market_equities",
    "ttf_gas": "european_natural_gas",
    "european_gas": "european_natural_gas",
    "chip_supply_chain": "semiconductor_supply",
    "semiconductors": "semiconductor_supply",
}

MAX_HISTORY_PER_EDGE = 12
MAX_EDGES_BEFORE_PRUNE = 250
STALE_EDGE_DAYS = 180


class CausalClaim(BaseModel):
    """A single structured cause-and-effect relationship extracted from news."""

    source_id: str = Field(
        description="Canonical snake_case entity identifier for the cause (e.g. 'fed_interest_rate')."
    )
    source_label: str = Field(
        description="Clean human-readable label for the cause entity (e.g. 'Fed Interest Rate')."
    )
    source_category: CategoryType = Field(
        description="Domain category of the cause entity."
    )
    target_id: str = Field(
        description="Canonical snake_case entity identifier for the effect (e.g. 'gold_price')."
    )
    target_label: str = Field(
        description="Clean human-readable label for the effect entity (e.g. 'Gold Price')."
    )
    target_category: CategoryType = Field(
        description="Domain category of the effect entity."
    )
    relation: RelationType = Field(
        description=(
            "Causal direction: DRIVES (positive driver), INVERSELY_IMPACTS (opposite movement), "
            "DISRUPTS (supply/geopolitical shock), SUPPORTS (stabilizing tailwind), "
            "PRESSURES (downward or margin headwind)."
        )
    )
    headline: str = Field(description="Exact headline from the input articles supporting this link.")
    url: str = Field(description="Exact URL from the input articles supporting this link.")
    summary: str = Field(
        description="Concise 1-2 sentence explanation of the cause-and-effect mechanism."
    )
    confidence: float = Field(
        ge=0.0,
        le=1.0,
        description="Confidence score from 0.0 to 1.0 that the article states a clear causal link.",
    )


class CausalExtractionBatch(BaseModel):
    """Structured batch of causal relationships returned by Gemini."""

    claims: list[CausalClaim] = Field(
        default_factory=list,
        description="High-signal macroeconomic or geopolitical cause-and-effect links.",
    )


@dataclass(frozen=True)
class NewsArticle:
    source: str
    headline: str
    url: str
    summary: str
    published: str  # YYYY-MM-DD


def slugify_id(raw: str) -> str:
    """Normalize an entity string into clean lowercase snake_case."""
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "_", raw.strip().lower()).strip("_")
    return re.sub(r"_+", "_", cleaned)


def is_safe_http_url(raw_url: str) -> bool:
    """Return True only for http:// or https:// URLs with a non-empty host."""
    try:
        parsed = urlparse((raw_url or "").strip())
        return parsed.scheme.lower() in ("http", "https") and bool(parsed.netloc)
    except Exception:
        return False


def canonicalize_url(raw_url: str) -> str:
    """Strip tracking query parameters and fragments for reliable deduplication."""
    try:
        parsed = urlparse(raw_url.strip())
        return urlunparse((parsed.scheme, parsed.netloc, parsed.path, "", "", ""))
    except Exception:
        return raw_url.strip()


def strip_html(text: str) -> str:
    """Remove HTML tags, decode HTML entities, and collapse whitespace from RSS descriptions."""
    no_tags = re.sub(r"<[^>]+>", " ", text or "")
    unescaped = html.unescape(no_tags)
    return re.sub(r"\s+", " ", unescaped).strip()


def parse_entry_date(entry: dict) -> datetime | None:
    """Extract a timezone-aware UTC datetime from an RSS entry if available."""
    for field in ("published_parsed", "updated_parsed"):
        parsed_struct = entry.get(field)
        if parsed_struct:
            try:
                return datetime(*parsed_struct[:6], tzinfo=timezone.utc)
            except Exception:
                pass
    for field in ("published", "updated"):
        raw = entry.get(field)
        if raw:
            try:
                dt = parsedate_to_datetime(raw)
                return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
            except Exception:
                pass
    return None


def fetch_rss_articles(max_articles: int = 55, lookback_hours: int = 48) -> list[NewsArticle]:
    """Fetch, filter, and deduplicate recent global news articles from free RSS feeds."""
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=lookback_hours)
    seen_urls: set[str] = set()
    seen_titles: set[str] = set()
    articles: list[NewsArticle] = []

    headers = {
        "User-Agent": "WorldPulseBot/1.0 (+https://github.com/worldpulse; RSS macro aggregator)"
    }

    for source_name, feed_url in RSS_FEEDS:
        try:
            req = urllib.request.Request(feed_url, headers=headers)
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw_xml = resp.read()
            parsed = feedparser.parse(raw_xml)
        except Exception as exc:
            logger.warning("Failed to fetch feed %s (%s): %s", source_name, feed_url, exc)
            continue

        entries = getattr(parsed, "entries", []) or []
        logger.info("Fetched %d entries from %s", len(entries), source_name)

        for entry in entries[:15]:
            title = strip_html(entry.get("title", ""))
            link = (entry.get("link") or "").strip()
            if not title or not is_safe_http_url(link):
                continue

            norm_url = canonicalize_url(link)
            norm_title = re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()
            if norm_url in seen_urls or norm_title in seen_titles:
                continue

            entry_dt = parse_entry_date(entry)
            if entry_dt and entry_dt < cutoff:
                continue

            summary = strip_html(entry.get("summary") or entry.get("description") or "")[:360]
            pub_date = (entry_dt or now).strftime("%Y-%m-%d")

            seen_urls.add(norm_url)
            seen_titles.add(norm_title)
            articles.append(
                NewsArticle(
                    source=source_name,
                    headline=title,
                    url=link,
                    summary=summary,
                    published=pub_date,
                )
            )

            if len(articles) >= max_articles:
                return articles

    return articles


def load_graph(graph_path: Path) -> dict:
    """Load existing graph JSON or initialize an empty valid schema."""
    if not graph_path.exists():
        return {
            "last_updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "nodes": [],
            "edges": [],
        }

    with graph_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)

    data.setdefault("nodes", [])
    data.setdefault("edges", [])
    return data


def save_graph(graph_path: Path, graph: dict) -> None:
    """Write graph JSON atomically with stable formatting for clean git diffs."""
    graph_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = graph_path.with_suffix(".json.tmp")
    with tmp_path.open("w", encoding="utf-8") as fh:
        json.dump(graph, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    tmp_path.replace(graph_path)


class EntityResolver:
    """Maps extracted entity names/IDs onto existing canonical graph nodes."""

    def __init__(self, existing_nodes: list[dict]) -> None:
        self.nodes_by_id: dict[str, dict] = {n["id"]: n for n in existing_nodes}
        self.label_to_id: dict[str, str] = {
            n["label"].strip().lower(): n["id"] for n in existing_nodes
        }

    def resolve(self, raw_id: str, raw_label: str, category: str) -> tuple[str, str, str]:
        slug = slugify_id(raw_id or raw_label)
        if not slug:
            slug = "unknown_entity"

        # 1. Explicit alias dictionary
        if slug in ENTITY_ALIASES:
            canonical_id = ENTITY_ALIASES[slug]
            if canonical_id in self.nodes_by_id:
                node = self.nodes_by_id[canonical_id]
                return node["id"], node["label"], node["category"]
            slug = canonical_id

        # 2. Exact ID match
        if slug in self.nodes_by_id:
            node = self.nodes_by_id[slug]
            return node["id"], node["label"], node["category"]

        # 3. Exact label match (case-insensitive)
        norm_label = raw_label.strip().lower()
        if norm_label in self.label_to_id:
            node = self.nodes_by_id[self.label_to_id[norm_label]]
            return node["id"], node["label"], node["category"]

        # 4. High-similarity fuzzy match against existing node IDs/labels
        best_id: str | None = None
        best_score = 0.0
        for existing_id, node in self.nodes_by_id.items():
            id_score = difflib.SequenceMatcher(None, slug, existing_id).ratio()
            label_score = difflib.SequenceMatcher(
                None, norm_label, node["label"].strip().lower()
            ).ratio()
            score = max(id_score, label_score)
            if score > best_score:
                best_score = score
                best_id = existing_id

        if best_id and best_score >= 0.85:
            node = self.nodes_by_id[best_id]
            return node["id"], node["label"], node["category"]

        # 5. Register as a new canonical node
        clean_label = raw_label.strip() or slug.replace("_", " ").title()
        new_node = {
            "id": slug,
            "label": clean_label,
            "category": category,
            "mentions": 0,
        }
        self.nodes_by_id[slug] = new_node
        self.label_to_id[clean_label.lower()] = slug
        return slug, clean_label, category


def build_extraction_prompt(articles: list[NewsArticle], existing_nodes: list[dict]) -> str:
    """Build a compact, high-precision prompt for single-batch Gemini extraction."""
    existing_catalog = "\n".join(
        f"- {n['id']} ({n['label']} | {n['category']})" for n in existing_nodes
    )
    article_block = "\n".join(
        f"[{idx + 1}] ({a.published} | {a.source}) {a.headline}\n"
        f"URL: {a.url}\n"
        f"Snippet: {a.summary}"
        for idx, a in enumerate(articles)
    )

    return f"""You are a macroeconomic and geopolitical intelligence analyst building WorldPulse, a structured Daily Causal World Graph.

Analyze the news items below and extract ONLY clear, explicit cause-and-effect relationships between macroeconomic, financial, commodity, currency, equity, policy, or geopolitical concepts.

Rules:
1. Prefer REUSING an existing canonical entity ID from the catalog below whenever an article refers to the same concept (even with different phrasing).
2. Create a new snake_case ID only when no existing entity matches. Keep entity concepts macro-level and reusable across days (e.g., "ecb_interest_rate", "chinese_stimulus", "semiconductor_supply", "japanese_yen"), NOT one-off person names or tiny company ticker trivia unless systemically important.
3. Never emit self-loops (source_id must differ from target_id).
4. Extract up to 20 of the strongest, highest-signal causal relationships from today's batch. Skip vague or speculative headlines.
5. Copy the exact headline and exact URL from the corresponding news item.
6. Write a crisp 1-2 sentence summary explaining the causal transmission mechanism.

Existing Canonical Entities:
{existing_catalog or "(none yet)"}

Today's News Articles:
{article_block}
"""


def extract_claims_with_gemini(
    articles: list[NewsArticle],
    existing_nodes: list[dict],
    model: str = DEFAULT_MODEL,
) -> list[CausalClaim]:
    """Call Gemini API with strict Pydantic structured JSON output."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY environment variable is not set. "
            "Export GEMINI_API_KEY or run with --skip-llm to test RSS ingestion."
        )

    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    client = genai.Client(api_key=api_key)
    prompt = build_extraction_prompt(articles, existing_nodes)

    candidate_models: list[str] = []
    for m in [model, *FALLBACK_MODELS]:
        if m and m not in candidate_models:
            candidate_models.append(m)

    response = None
    last_error: Exception | None = None
    retry_delays = (5, 15)

    for candidate in candidate_models:
        for attempt in range(len(retry_delays) + 1):
            try:
                logger.info(
                    "Sending %d articles to Gemini model '%s' (attempt %d/%d)...",
                    len(articles),
                    candidate,
                    attempt + 1,
                    len(retry_delays) + 1,
                )
                response = client.models.generate_content(
                    model=candidate,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=CausalExtractionBatch,
                        temperature=0.15,
                    ),
                )
                logger.info("Received structured extraction response from '%s'.", candidate)
                break
            except genai_errors.APIError as exc:
                last_error = exc
                status_code = getattr(exc, "code", None)
                err_str = str(exc)

                if status_code == 404 or "NOT_FOUND" in err_str:
                    logger.warning(
                        "Model '%s' unavailable (404), trying next fallback...", candidate
                    )
                    break

                is_transient = (
                    status_code in (429, 500, 502, 503, 504)
                    or "UNAVAILABLE" in err_str
                    or "RESOURCE_EXHAUSTED" in err_str
                )
                if is_transient:
                    if attempt < len(retry_delays):
                        delay = retry_delays[attempt]
                        logger.warning(
                            "Transient API error (%s) on '%s'; retrying in %ds...",
                            status_code,
                            candidate,
                            delay,
                        )
                        time.sleep(delay)
                        continue
                    logger.warning(
                        "Model '%s' remained unavailable after retries; trying next fallback...",
                        candidate,
                    )
                    break

                raise

        if response is not None:
            break

    if response is None:
        raise RuntimeError(f"All Gemini models failed: {last_error}")

    raw_text = (response.text or "").strip()
    if not raw_text:
        logger.warning("Gemini returned an empty response.")
        return []

    batch = CausalExtractionBatch.model_validate_json(raw_text)
    filtered = [c for c in batch.claims if c.confidence >= 0.65]
    logger.info(
        "Gemini returned %d claims (%d passed confidence >= 0.65).",
        len(batch.claims),
        len(filtered),
    )
    return filtered


def merge_claims_into_graph(
    graph: dict,
    claims: list[CausalClaim],
    article_dates_by_url: dict[str, str],
    today_iso: str,
) -> tuple[dict, int]:
    """Idempotently merge extracted causal claims into the graph structure."""
    resolver = EntityResolver(graph.get("nodes", []))
    edges: list[dict] = list(graph.get("edges", []))
    edge_index: dict[tuple[str, str, str], dict] = {
        (e["source"], e["target"], e["relation"]): e for e in edges
    }

    added_events = 0

    for claim in claims:
        src_id, _, _ = resolver.resolve(
            claim.source_id, claim.source_label, claim.source_category
        )
        tgt_id, _, _ = resolver.resolve(
            claim.target_id, claim.target_label, claim.target_category
        )

        if src_id == tgt_id:
            continue

        raw_url = claim.url.strip()
        if not is_safe_http_url(raw_url):
            logger.warning("Skipping claim with invalid/non-HTTP URL: %r", raw_url)
            continue

        norm_url = canonicalize_url(raw_url)
        event_date = article_dates_by_url.get(norm_url, today_iso)
        history_item = {
            "date": event_date,
            "headline": claim.headline.strip(),
            "url": raw_url,
            "summary": claim.summary.strip(),
        }

        key = (src_id, tgt_id, claim.relation)
        existing_edge = edge_index.get(key)

        if existing_edge is not None:
            existing_history = existing_edge.setdefault("history", [])
            already_present = any(
                canonicalize_url(h.get("url", "")) == norm_url
                or (
                    h.get("date") == event_date
                    and h.get("headline", "").strip().lower()
                    == history_item["headline"].lower()
                )
                for h in existing_history
            )
            if already_present:
                continue

            existing_history.insert(0, history_item)
            existing_history.sort(key=lambda h: h.get("date", ""), reverse=True)
            del existing_history[MAX_HISTORY_PER_EDGE:]

            existing_edge["weight"] = int(existing_edge.get("weight", 1)) + 1
            existing_edge["last_seen"] = max(existing_edge.get("last_seen", ""), event_date)
        else:
            new_edge = {
                "source": src_id,
                "target": tgt_id,
                "relation": claim.relation,
                "weight": 1,
                "last_seen": event_date,
                "history": [history_item],
            }
            edges.append(new_edge)
            edge_index[key] = new_edge

        resolver.nodes_by_id[src_id]["mentions"] = (
            int(resolver.nodes_by_id[src_id].get("mentions", 0)) + 1
        )
        resolver.nodes_by_id[tgt_id]["mentions"] = (
            int(resolver.nodes_by_id[tgt_id].get("mentions", 0)) + 1
        )
        added_events += 1

    # Prune very old low-weight edges only if the graph grows beyond threshold
    if len(edges) > MAX_EDGES_BEFORE_PRUNE:
        cutoff_str = (
            datetime.now(timezone.utc) - timedelta(days=STALE_EDGE_DAYS)
        ).strftime("%Y-%m-%d")
        edges = [
            e
            for e in edges
            if int(e.get("weight", 1)) > 1 or e.get("last_seen", "") >= cutoff_str
        ]

    # Keep only nodes that either already existed with mentions > 0 or participate in an edge
    active_node_ids = {e["source"] for e in edges} | {e["target"] for e in edges}
    nodes = [
        node
        for node_id, node in resolver.nodes_by_id.items()
        if node_id in active_node_ids
    ]

    nodes.sort(key=lambda n: (-int(n.get("mentions", 0)), n["id"]))
    # Sort edges by weight descending, then last_seen descending (newest first), then endpoints ascending
    edges.sort(key=lambda e: (e["source"], e["target"], e.get("relation", "")))
    edges.sort(key=lambda e: e.get("last_seen", ""), reverse=True)
    edges.sort(key=lambda e: int(e.get("weight", 1)), reverse=True)

    updated_graph = {
        "last_updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "nodes": nodes,
        "edges": edges,
    }
    return updated_graph, added_events


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Update WorldPulse causal graph from daily RSS news.")
    parser.add_argument(
        "--graph-path",
        type=Path,
        default=DEFAULT_GRAPH_PATH,
        help="Path to public/data/graph.json",
    )
    parser.add_argument(
        "--model",
        type=str,
        default=DEFAULT_MODEL,
        help="Gemini model name (default: gemini-3.5-flash-lite)",
    )
    parser.add_argument(
        "--max-articles",
        type=int,
        default=55,
        help="Maximum deduplicated RSS articles to send to Gemini.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run pipeline without writing changes to graph.json.",
    )
    parser.add_argument(
        "--skip-llm",
        action="store_true",
        help="Fetch RSS feeds and validate existing graph without calling Gemini API.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    today_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    logger.info("Loading graph from %s", args.graph_path)
    graph = load_graph(args.graph_path)
    logger.info(
        "Loaded %d nodes and %d edges (last_updated=%s).",
        len(graph["nodes"]),
        len(graph["edges"]),
        graph.get("last_updated"),
    )

    articles = fetch_rss_articles(max_articles=args.max_articles)
    logger.info("Collected %d unique recent articles across RSS feeds.", len(articles))

    if not articles:
        logger.warning("No recent articles retrieved. Leaving graph unchanged.")
        return 0

    if args.skip_llm:
        logger.info("--skip-llm active. Sample headlines fetched:")
        for sample in articles[:5]:
            logger.info("  [%s] %s (%s)", sample.source, sample.headline, sample.published)
        return 0

    claims = extract_claims_with_gemini(
        articles=articles,
        existing_nodes=graph["nodes"],
        model=args.model,
    )

    article_dates = {canonicalize_url(a.url): a.published for a in articles}
    updated_graph, added_events = merge_claims_into_graph(
        graph=graph,
        claims=claims,
        article_dates_by_url=article_dates,
        today_iso=today_iso,
    )

    logger.info(
        "Merge complete: +%d new causal evidence events (%d nodes, %d edges total).",
        added_events,
        len(updated_graph["nodes"]),
        len(updated_graph["edges"]),
    )

    if args.dry_run:
        logger.info("--dry-run active. Skipping write to %s.", args.graph_path)
        return 0

    if added_events == 0:
        logger.info("No new unique causal evidence added today; refreshing last_updated timestamp.")

    save_graph(args.graph_path, updated_graph)
    logger.info("Saved updated graph to %s.", args.graph_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
