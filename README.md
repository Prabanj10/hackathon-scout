# Hackathon Scout

**An open agentic website that finds genuine open online hackathons, ranks them for your skills, and plans an entry you submit on time.**

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It follows the [open agentic web specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md): the site publishes its agent network as data, the network runs in the visitor's browser on the visitor's own model key, and **any other agentic website can ask it about hackathons**.

## What it does

- **Lists only genuine hackathons.** Every open online hackathon on Devpost's public listing, minus those with no named host, no prize or stated outcome, an invite-only entry or a passed deadline. Ones that are real but need a closer look (non-cash prizes, few entrants, students only) are marked "check", with the reason.
- **Ranks them for you.** Enter your skills, and each hackathon gets a 0–100 score from prize, time left, competition and fit, with the reasons spelled out.
- **Says what to check.** Each hackathon shows who can enter, what to submit and its exact deadline where these were checked on its own pages, and lists what to confirm in the official rules.
- **Plans your entry.** A dated plan from today to the deadline, aiming to submit a day early, sized to the hours you have.
- **Keeps a shortlist** in your browser.
- **Has an assistant.** Two agents run in your browser. The **scout** searches, explains and keeps the shortlist; the **entry planner** builds the timeline and a submission checklist. They answer only from the site's own data and functions.
- **Lets other agent sites ask it.** Its action bridge shares three read-only actions (search, details, plan) with every origin, since they return only public listing data. A portfolio site's or a community site's assistant can ask Hackathon Scout "hackathons for a Python developer closing after 10 January" and get grounded answers.

It never registers anyone, accepts terms, answers eligibility questions or submits a project. Those stay with the entrant, on the hackathon's own page.

## The agent network

| Agent | Role | Tools |
|---|---|---|
| `hackathon_scout` (front) | Searches, explains, keeps the shortlist, delegates planning | `website_get_scout_state`, `website_search_hackathons`, `website_get_hackathon`, `website_set_shortlisted`, `entry_planner` |
| `entry_planner` | Dated plan and submission checklist for one hackathon | `website_get_hackathon`, `website_plan_entry` |

| Action | Effect | Wraps |
|---|---|---|
| `get_scout_state` | read | `App.page.getState()`: date, data source and age, themes, caveats, shortlist |
| `search_hackathons` | read | `App.page.search()` → `ScoutData.search()` |
| `get_hackathon` | read | `App.page.details()` → `ScoutData.details()` |
| `plan_entry` | read | `App.page.plan()` → `ScoutData.plan()` |
| `set_shortlisted` | write (undoable) | `App.page.setShortlisted()` |

The page's own buttons call the same `App.page` methods, so the assistant and the page share one set of rules. Shared with other sites through `site/bridge/bridge-actions.js`: `search_hackathons`, `get_hackathon` and `plan_entry` (callers: `*`). The shortlist is not shared.

**Network URL:** `https://prabanj10.github.io/hackathon-scout/hackathon_scout` (the folder that holds `agent-manifest.json`, then the network name). A site that calls it gets no site tools of its own here: its visitors are pointed to this site's page for the shortlist.

## Data

`scripts/update-data.mjs` reads Devpost's public hackathon listing JSON (open, online), applies the genuineness filter, merges facts checked by hand on each hackathon's own pages from `data/verified.json` (exact deadline, eligibility, requirements, cash notes), and writes `site/data/hackathons.json`. It reads no hackathon pages and uses no login. The GitHub Actions workflow refreshes it every day at 07:00 IST before publishing. If the listing can't be reached, the committed data is published instead.

Deadlines not marked as checked are estimates: the listing gives only the end date, so the site assumes 5 pm US Eastern on that date.

## Run it locally

Needs Node.js 22 or newer.

```shell
npm run data     # refresh site/data/hackathons.json from the public listing
npm run build    # HOCON -> site/hackathon_scout.network.json, discovery files and bridge
npm test         # 17 tests: data rules, data builder, network, actions, bridge (no LLM calls)
npm run serve    # http://127.0.0.1:8080/ with CORS on the public files
```

To try the assistant, open **⚙ AI model settings** under "Ask Hackathon Scout" and connect a provider (Otari, OpenRouter, OpenAI and others; the default model is `alibaba/qwen3.8-flash` on hosted Otari). **Your messages and the page data the assistant reads go to the provider you choose.** On `127.0.0.1` the runtime also keeps the key in a cookie any local site can read, so use a key with a low spending limit, and afterwards select **Delete setup** under Advanced settings and close the tab.

Conformance check (Cognizant's judging tool, from a clone of the agentic-web repo):

```shell
node <agentic-web>/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site --scripted-only
```

Result on 23 Dec 2026: **PASS** on the live site (https://prabanj10.github.io/hackathon-scout/), every check passing.

## Hosting

`.github/workflows/pages.yml` publishes `site/` (without `tests/`) to GitHub Pages, which serves every file with `Access-Control-Allow-Origin: *` and HTTPS, as the spec needs for `agent-manifest.json`, `hackathon_scout.network.json`, `links.json`, `agent-mcp.json` and the `.well-known/` files. In the repository settings, set **Pages → Source** to **GitHub Actions**.

## Files

```
site/                          the published site
  index.html, styles.css       the page
  js/scout-data.js             data rules: search, ranking, details, plans (no DOM)
  js/scout.js                  App.page: the page's operations and drawing
  js/action-schemas.js         argument schemas shared by page and bridge actions
  site-actions.js              the page's actions for the assistant (website_* tools)
  site.js                      mounts the assistant (from the agentify-website template)
  hackathon_scout.hocon        the agent network (source of truth)
  hackathon_scout.network.json built from the HOCON (do not edit)
  agent-manifest.json, links.json, agent-mcp.json, .well-known/   discovery files
  bridge/                      action bridge for other agent sites (bridge-actions.js is ours)
  runtime/                     Cognizant's browser runtime, unchanged (Apache-2.0)
  data/hackathons.json         generated data
  tests/                       Node tests with a scripted model
scripts/update-data.mjs        builds the data from the public listing
data/verified.json             facts checked by hand on hackathon pages
tools/agentify-website/        Cognizant's agentify-website kit: build, serve, partner check (Apache-2.0)
```

## Limits

- Static hosting with the reference runtime. The assistant runs only while the tab is open.
- Visitors bring their own model key; the LLM provider must allow browser calls (CORS).
- The network file, including the agents' instructions, is public by design.
- Covers Devpost's listing only. Other sites have no public listing to read.
- Eligibility and exact deadlines are shown only where checked by hand. Always read the official rules.

## Licence

MIT for this project's code. `site/runtime/` and `tools/agentify-website/` are from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) under Apache-2.0.
