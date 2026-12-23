# Devpost submission: Open Agentic Web Challenge

Hackathon: https://cognizant-agenticweb.devpost.com/
Deadline: **Mon 11 Jan 2027, 9:30 pm IST** (8:00 am Pacific). Aim to submit by **10 Jan**.

Fill the form yourself. Items in [brackets] need your input. Don't claim anything that isn't true.

---

## Project name
Hackathon Scout

## Tagline
An open agentic website that finds genuine online hackathons, ranks them for your skills, and plans an entry you submit on time.

## Site URL (required)
https://prabanj10.github.io/hackathon-scout/ (repository: https://github.com/Prabanj10/hackathon-scout)

## Story

```markdown
## Inspiration
I just entered my first big online hackathon and lost hours on the boring parts: scrolling listings, opening rules pages to find out who can enter, spotting "prizes" that turn out to be credits, and working out the deadline in my own time zone. Every developer who hunts for hackathons repeats that work. On the agentic web it should be done once, published once, and asked by any agent.

## What it does
Hackathon Scout is an open agentic website for finding genuine online hackathons.
- **Genuine only:** it lists every open online hackathon on Devpost's public listing, minus the ones with no named host, no prize or stated outcome, invite-only entry or a passed deadline. Real-but-tricky ones (non-cash prizes, students only, few entrants) are marked "check", with the reason.
- **Ranked for you:** a 0-100 score from prize, time left, competition and fit with your skills, with the reasons written out.
- **Know before you enter:** who can enter, what to submit and the exact deadline, where checked on the hackathon's own pages, plus what to confirm in the official rules.
- **Plan to submit on time:** a dated plan from today to a day before the deadline, sized to the hours you have.
- **An assistant in your browser:** two agents. The scout searches, explains and keeps your shortlist; the entry planner builds the timeline and a submission checklist. Both answer only from the site's own data and functions.
- **Ask it from any agent site:** its action bridge shares three read-only actions (search, details, plan) with every origin, so a portfolio site's or a dev community's assistant can ask Hackathon Scout for hackathons that suit its visitor.
It never registers, accepts terms, answers eligibility questions or submits for anyone. That stays with the entrant.

## How we built it
- **Spec first:** the site follows the open agentic web MVP specification. `agent-manifest.json` indexes a data-only network (`hackathon_scout.network.json`, built from HOCON), with the discovery files under `.well-known/`.
- **Runtime:** Cognizant's reference browser runtime and agentify-website kit, unchanged. The network runs in the visitor's browser on their own key (BYOK: Otari, OpenRouter, OpenAI and others).
- **Grounded tools:** five site actions (`get_scout_state`, `search_hackathons`, `get_hackathon`, `plan_entry`, `set_shortlisted`) wrap the same `App.page` methods the page's own buttons use, so the agents and the page share one set of rules. All are read-only except the undoable shortlist write.
- **Agent-to-agent:** `bridge/bridge-actions.js` shares the three public reads with `*`, so other agentic websites can run Hackathon Scout's network with grounded data.
- **Data:** a small Node script reads Devpost's public listing JSON once a day (GitHub Actions), applies the genuineness filter and merges facts I checked by hand on each hackathon's own pages. Static hosting on GitHub Pages, which gives HTTPS and CORS.
- **Tested:** 17 Node tests with the real runtime and a scripted model (data rules, data builder, network validity, actions, the scout-to-planner hand-off, the bridge, the call-size budget). Cognizant's conformance check passes.
- **AI tools:** built with help from Claude Code (Anthropic's coding assistant) for research, code and docs, which I reviewed and tested. See the disclosure below.

## Challenges we ran into
- **The runtime's strict JSON Schema subset:** my id schema used `pattern`, which the runtime refuses at registration. The test suite caught it before it broke the live assistant.
- **Honest deadlines:** the public listing gives only the end date, so most deadlines are estimates. The site says so everywhere and shows exact times only where I checked the hackathon's page.
- **"Genuine" is subtle:** one hackathon's "$33,001" total paid only $93 in cash for first place. Another was students-only. Those facts are now flagged, not hidden.
- **Conformance details:** a shortlist "remove" action triggered a reversibility warning. Merging add and remove into one undoable `set_shortlisted` action made the intent clear.

## Accomplishments that we're proud of
- It passes Cognizant's conformance check, with two agents and five grounded site actions.
- Any agent site can ask it, with no backend and no keys on the server.
- It's useful on day one: its genuineness filter and hand-checked facts caught a students-only "$33,001" hackathon that paid $93 in cash.

## What we learned
- Publishing a network as data, with actions that wrap the page's own functions, keeps agents honest: they can't promise what the site can't do.
- Agent-to-agent sharing needs a clear line between public reads (shared with everyone) and personal state (the shortlist stays on the site).

## What's next for Hackathon Scout
- More sources as they publish open listings or their own agent networks (agent-to-agent, not scraping).
- Link to hackathon hosts' own agentic sites for live rules and Q&A.
- Calendar export for the entry plan.
```

## Built with
`javascript`, `html5`, `css3`, `node.js`, `open-agentic-web`, `neuro-san`, `json`, `github-pages`, `github-actions`, `otari`

## Video
[YouTube link: under 2 minutes, **Public**, your own voice. Script: docs/video-script.md]

## Screenshots
Upload from docs/screenshots/: 1-home, 2-ranked-results, 3-details-checked, 4-entry-plan, 5-assistant. Add one of the assistant answering after your own test.

## Otari (only if you used it)
[If you tried the assistant with an Otari key: the email on your Otari account, and one sentence on a problem you met with Otari and how it could improve.]

## AI-tool disclosure

```markdown
### Use of AI tools
This project was built with help from Claude Code (Anthropic's AI coding assistant), used for researching the specification, writing and refactoring code and tests, and drafting documentation. I reviewed, tested and deployed everything myself, and the demo video is in my own voice. At runtime the site's agents use the large language model the visitor chooses (default: alibaba/qwen3.8-flash on Otari).
```

## Before you submit (you)
- [ ] Register on the hackathon page and read the official rules.
- [ ] Repository public, licence visible; Pages deployed; site URL works logged out.
- [ ] Run the conformance check against the live https URL.
- [ ] Try the assistant with your own low-limit key; then delete the setup.
- [ ] Record the video in your own voice, under 2 minutes, upload as Public.
- [ ] Answer eligibility questions and accept terms yourself; submit; check the project page logged out.
