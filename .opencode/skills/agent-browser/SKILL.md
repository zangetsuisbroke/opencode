---
name: agent-browser
description: "Camoufox/anti-detect browser automation for AI agents via inference.sh belt CLI. Use to scrape sites that block plain HTTP or search (Reddit, X, forums, paywalled pages, JS-rendered content), bypass bot walls, extract page content, and take screenshots. Triggers: scrape, web automation, bypass block, reddit, javascript-rendered. NEVER run belt commands via Bash without loading this skill."
---

# Agent Browser (Camoufox)

Browser automation for AI agents via [inference.sh](https://inference.sh) using the Camoufox anti-detection browser backend. Playwright-style interaction with an `@e` ref element system.

Operate on **this box**: `belt` CLI is installed; the `agent-browser` app may not yet be provisioned on the account (`belt app list` says "no applications"). First attempt each call; if you get `failed to get app: App not found`, fall back to the **Fallback guide** below — never block the loop on the browser.

## Quick Start

```bash
belt login

# Open a page and get interactive elements (@e1, @e2, ...)
belt app run agent-browser --function open --session new --input '{"url": "https://example.com"}'
# → capture session_id and element refs

# Re-fetch page state after navigation (refs are invalidated by navigation)
belt app run agent-browser --function snapshot --session $SID --input '{}'

# Interact
belt app run agent-browser --function interact --session $SID --input '{"action":"fill","ref":"@e1","text":"..."}'
belt app run agent-browser --function interact --session $SID --input '{"action":"click","ref":"@e2"}'
belt app run agent-browser --function interact --session $SID --input '{"action":"press","text":"Enter"}'

# Run JavaScript on the page (use for scraping loops)
belt app run agent-browser --function execute --session $SID --input '{"code":"document.body.innerText.slice(0,5000)"}'

# Full-page screenshot
belt app run agent-browser --function screenshot --session $SID --input '{"full_page":true}'

# Done (returns video if record_video was set on open)
belt app run agent-browser --function close --session $SID --input '{}'
```

## Workflow

1. **Open** → 2. **Interact/Snapshot** → 3. **Re-snapshot** after every navigation (refs invalidate) → 4. **Close**.

Good defaults: set `"record_video": false` for fast looping; wait after dynamic loads with `{"action":"wait","wait_ms":1500}` before snapshotting.

## Fallback guide (when the Camoufox app is unreachable)

Scraping targets that block plain HTTP (e.g. Reddit's `.json` API returns 403/302) can usually still be harvested through the search provider instead:

- `websearch` query with `site:reddit.com <subreddit> <topic>` and `numResults` raised — it returns indexed thread content with quoted excerpts.
- Combine several topical queries to approximate the front page.
- Record provenance honestly in any output .md: "retrieved 2026-08-29 via websearch-indexed thread content; direct scraping bot-blocked."

Never let a blocked scrape stall the loop: fall back, log the source, continue.

## Reddit notes

- `https://www.reddit.com/r/<sub>/.json` and `old.reddit.com` → 403/302 botwall from this box without cookies.
- Quoted excerpts from `websearch` are the practical path today.

Documentation: https://inference.sh/docs/extend/sessions