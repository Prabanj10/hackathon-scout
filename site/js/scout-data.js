// Hackathon Scout's data and rules. No DOM: the page (scout.js), the action bridge that
// other agent sites call (bridge/bridge-actions.js) and the Node tests all use this module,
// so the assistant, the page's own controls and partner sites share one set of rules.

const DAY = 86400000;

/**
 * Loads the hackathon list and answers searches, details and entry plans over it.
 */
export class ScoutData {
  /** The data file, next to this folder. */
  static DATA_URL = new URL("../data/hackathons.json", import.meta.url).href;

  /** Sort orders a search accepts. */
  static SORTS = ["best_match", "deadline", "prize", "fewest_entrants"];

  /** Most results one search returns. */
  static MAX_RESULTS = 15;

  /** Tests and the page can pin the clock. */
  static now = () => Date.now();

  /**
   * :param data: The parsed hackathons.json.
   */
  constructor(data) {
    this.data = data;
    this.byId = new Map(data.hackathons.map((h) => [h.id, h]));
  }

  /**
   * Fetch and parse the data file.
   *
   * :param url: Where to read it, by default the site's own data file.
   * :return: A promise of a ScoutData.
   */
  static async load(url = ScoutData.DATA_URL) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The hackathon list answered ${response.status}.`);
    }
    return new ScoutData(await response.json());
  }

  /** Every theme in the data, sorted, for the page's filter and the action schema. */
  themes() {
    return [...new Set(this.data.hackathons.flatMap((h) => h.themes))].sort();
  }

  /** Every hackathon id, for the action schemas. */
  ids() {
    return [...this.byId.keys()];
  }

  /** Days from now until the deadline, one decimal. */
  daysLeft(h) {
    return Math.round(((Date.parse(h.deadline) - ScoutData.now()) / DAY) * 10) / 10;
  }

  /**
   * What the site holds: when the data was updated, how many are open, the themes, and the
   * caveats a visitor should know. Changes nothing.
   */
  summary() {
    const open = this.data.hackathons.filter((h) => this.daysLeft(h) > 0);
    return {
      today: new Date(ScoutData.now()).toISOString(),
      dataUpdatedAt: this.data.updatedAt,
      source: this.data.source,
      sourceUrl: this.data.sourceUrl,
      openCount: open.length,
      closingWithin7Days: open.filter((h) => this.daysLeft(h) <= 7).length,
      rejectedCount: this.data.rejectedCount,
      themes: this.themes(),
      sorts: ScoutData.SORTS,
      caveats: [
        this.data.deadlineNote,
        "Status \"check\" means the hackathon is real but has something to read first, listed in its flags.",
        "Eligibility (age, country, students only, employer) is shown only where it was checked by hand. Always read the rules page before entering.",
        "This site only finds and plans. Registering, accepting terms, eligibility answers and submitting are done by the visitor on the hackathon's own page.",
      ],
    };
  }

  /**
   * Find open hackathons that match the visitor's filters, ranked.
   *
   * :param query: {skills, themes, text, minPrizeUsd, minDaysLeft, maxDaysLeft,
   *   includeCheck, includeStudentOnly, sort, limit}. Every field is optional.
   * :return: {ok: true, total, results} or {ok: false, reason}.
   */
  search(query = {}) {
    const sort = query.sort || "best_match";
    if (!ScoutData.SORTS.includes(sort)) {
      return { ok: false, reason: `Unknown sort "${sort}". Use one of: ${ScoutData.SORTS.join(", ")}.` };
    }
    const min = query.minDaysLeft ?? 0;
    const max = query.maxDaysLeft ?? Infinity;
    if (min > max) {
      return { ok: false, reason: "minDaysLeft is more than maxDaysLeft." };
    }
    const skills = ScoutData.words(query.skills);
    const themes = (query.themes || []).map((t) => t.toLowerCase());
    const text = String(query.text || "").trim().toLowerCase();
    const limit = Math.min(Math.max(query.limit || 10, 1), ScoutData.MAX_RESULTS);

    const matches = [];
    for (const h of this.data.hackathons) {
      const days = this.daysLeft(h);
      if (days <= 0 || days < min || days > max) continue;
      if ((query.minPrizeUsd || 0) > h.prizeUsd) continue;
      if (!query.includeCheck && h.status === "check") continue;
      if (!query.includeStudentOnly && ScoutData.isRestricted(h)) continue;
      if (themes.length && !h.themes.some((t) => themes.includes(t.toLowerCase()))) continue;
      if (text && !`${h.name} ${h.host} ${h.themes.join(" ")}`.toLowerCase().includes(text)) continue;
      matches.push(this.ranked(h, skills));
    }
    const order = {
      best_match: (a, b) => b.score - a.score,
      deadline: (a, b) => a.daysLeft - b.daysLeft,
      prize: (a, b) => b.prizeUsd - a.prizeUsd,
      fewest_entrants: (a, b) => (a.participants ?? 0) - (b.participants ?? 0),
    }[sort];
    matches.sort(order);
    return { ok: true, total: matches.length, sort, results: matches.slice(0, limit) };
  }

  /**
   * One hackathon's full record, with what to check on its rules page. Changes nothing.
   *
   * :param id: The hackathon id from a search.
   * :return: {ok: true, hackathon} or {ok: false, reason}.
   */
  details(id) {
    const h = this.byId.get(String(id));
    if (!h) {
      return { ok: false, reason: `No hackathon with id ${id}. Search first and use an id from the results.` };
    }
    return {
      ok: true,
      hackathon: {
        ...h,
        daysLeft: this.daysLeft(h),
        deadlineSource: h.deadlineChecked ? `Checked on the hackathon's page on ${h.checkedOn}.` : this.data.deadlineNote,
        checkOnRulesPage: [
          "The exact deadline and its time zone.",
          "Who can enter: age, country, students only, employees of sponsors.",
          "What to submit: video length and host, repository, licence, demo link.",
          "Whether work started before the hackathon, and AI-generated code, are allowed.",
          "The judging criteria, so the project answers each one.",
        ],
      },
    };
  }

  /**
   * A dated plan from today to the deadline, so the visitor submits early. Changes nothing.
   *
   * :param id: The hackathon id.
   * :param hoursPerWeek: How many hours a week the visitor can give, 1 to 80.
   * :return: {ok: true, plan} or {ok: false, reason}.
   */
  plan(id, hoursPerWeek = 10) {
    const h = this.byId.get(String(id));
    if (!h) {
      return { ok: false, reason: `No hackathon with id ${id}. Search first and use an id from the results.` };
    }
    if (!(hoursPerWeek >= 1 && hoursPerWeek <= 80)) {
      return { ok: false, reason: "hoursPerWeek must be between 1 and 80." };
    }
    const start = ScoutData.now();
    const end = Date.parse(h.deadline);
    const days = (end - start) / DAY;
    if (days <= 0) {
      return { ok: false, reason: "This hackathon's deadline has passed." };
    }
    // Submit a day early, or a quarter of the time early when less than four days are left.
    const submitBy = end - Math.min(DAY, (end - start) / 4);
    const span = submitBy - start;
    const at = (share) => new Date(start + span * share).toISOString();
    const hours = Math.round((days / 7) * hoursPerWeek);
    return {
      ok: true,
      plan: {
        hackathon: h.name,
        url: h.url,
        deadline: h.deadline,
        deadlineChecked: h.deadlineChecked,
        daysLeft: Math.round(days * 10) / 10,
        hoursAvailable: hours,
        fit: hours < 8 ? "Very tight. Keep the scope to one feature, or pick a later hackathon." : hours < 25 ? "Tight. Build one core feature well." : "Enough time for a polished entry.",
        steps: [
          { by: at(0), step: "Register on the hackathon page, read the rules and judging criteria, and check you are eligible." },
          { by: at(0.12), step: "Choose the idea and write a one-paragraph pitch that answers each judging criterion." },
          { by: at(0.6), step: "Have the core feature working end to end." },
          { by: at(0.8), step: "Freeze features. Fix bugs, write the README and testing steps, and deploy the demo link." },
          { by: at(0.92), step: "Record the demo video within the length limit and upload it as Public. Take screenshots." },
          { by: new Date(submitBy).toISOString(), step: "Fill in and submit the entry yourself, then open the project page logged out to check every link." },
        ],
      },
    };
  }

  /** Score one hackathon for a visitor's skills, with the reasons. */
  ranked(h, skills) {
    const days = this.daysLeft(h);
    const hay = ` ${[h.name, h.host, ...h.themes].join(" ").toLowerCase()} `;
    const matched = skills.filter((s) => new RegExp(`[^a-z0-9]${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z0-9]`).test(hay));
    const prize = Math.min(1, Math.log10(h.prizeUsd + 1) / 5);
    const time = days < 0.5 ? 0 : days < 5 ? days / 5 : days <= 30 ? 1 : Math.max(0.4, 1 - (days - 30) / 300);
    const reg = h.participants ?? 500;
    const competition = 0.5 * (1 - Math.min(1, Math.log10(reg + 1) / Math.log10(20001)))
      + 0.5 * Math.min(1, Math.log10(h.prizeUsd / (reg + 1) + 1) / Math.log10(51));
    const fit = skills.length ? Math.min(1, matched.length / Math.min(skills.length, 3)) : 0.5;
    const score = Math.round(30 * prize + 25 * time + 15 * competition + 30 * fit - (h.status === "check" ? 5 : 0));
    const why = [];
    if (matched.length) why.push(`Matches your skills: ${matched.join(", ")}.`);
    if (h.prizeUsd >= 10000) why.push(`Large prize (${h.prizeText}).`);
    if (days >= 5 && days <= 30) why.push("A good amount of time left.");
    if (days < 5) why.push("Closes soon.");
    if (reg < 300 && h.prizeUsd >= 1000) why.push("Few entrants for the prize.");
    if (h.deadlineChecked) why.push("Deadline and eligibility checked by hand.");
    return {
      id: h.id,
      name: h.name,
      host: h.host,
      url: h.url,
      prizeText: h.prizeText,
      prizeUsd: h.prizeUsd,
      cashNote: h.cashNote,
      deadline: h.deadline,
      deadlineChecked: h.deadlineChecked,
      daysLeft: days,
      participants: h.participants,
      themes: h.themes,
      status: h.status,
      flags: h.flags,
      eligibility: h.eligibility,
      score: Math.max(0, Math.min(100, score)),
      why,
    };
  }

  /** True when the rules limit entry to students, teens or members. */
  static isRestricted(h) {
    return /students? only|ages? 13 to 18|members only/i.test(`${h.eligibility} ${h.flags.join(" ")}`);
  }

  /** Lower-case words from a list or a string, for matching skills. */
  static words(input) {
    const list = Array.isArray(input) ? input : String(input || "").split(/[,;]/);
    return list.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
  }
}
