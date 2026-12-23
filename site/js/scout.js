// Hackathon Scout's page. App.page holds the page's operations: the page's own controls
// and the assistant's website_* tools (site-actions.js) both call them, so they share one
// set of rules. Rendering uses DOM calls only, no HTML strings.
import { ScoutData } from "./scout-data.js";

/**
 * The page's state and operations.
 */
class ScoutPage {
  /** Where the shortlist is kept in this browser. */
  static STORAGE_KEY = "hackathon-scout-shortlist";

  constructor() {
    this.data = null;
    this.ready = null;
    this.shortlist = ScoutPage.loadShortlist();
    this.shortlistVersion = 0;
    this.lastQuery = {};
    this.lastSkills = [];
  }

  /**
   * Load the data once. Every operation awaits this.
   *
   * :return: A promise of the ScoutData.
   */
  load() {
    if (!this.ready) {
      this.ready = ScoutData.load().then((data) => {
        this.data = data;
        // Drop shortlisted hackathons that are no longer listed.
        this.shortlist = this.shortlist.filter((id) => data.byId.has(id));
        return data;
      });
    }
    return this.ready;
  }

  /**
   * What the site holds, plus the visitor's shortlist and its version. Changes nothing.
   */
  async getState() {
    const data = await this.load();
    return {
      ...data.summary(),
      shortlist: {
        version: this.shortlistVersion,
        hackathons: this.shortlist.map((id) => data.ranked(data.byId.get(id), this.lastSkills)),
      },
    };
  }

  /**
   * Search, and show the results on the page.
   *
   * :param query: The filters, as ScoutData.search takes them.
   * :return: The search result, or {ok: false, reason}.
   */
  async search(query) {
    const data = await this.load();
    const result = data.search(query);
    if (result.ok) {
      this.lastQuery = query;
      this.lastSkills = ScoutData.words(query.skills);
      ScoutView.showFilters(query);
      ScoutView.showResults(result, this);
    }
    return result;
  }

  /**
   * One hackathon's details, shown on the page.
   *
   * :param id: The hackathon id.
   */
  async details(id) {
    const data = await this.load();
    const result = data.details(id);
    if (result.ok) {
      ScoutView.showDetails(result.hackathon, this);
    }
    return result;
  }

  /**
   * A dated plan to the deadline, shown on the page.
   *
   * :param id: The hackathon id.
   * :param hoursPerWeek: Hours a week the visitor can give.
   */
  async plan(id, hoursPerWeek) {
    const data = await this.load();
    const result = data.plan(id, hoursPerWeek);
    if (result.ok) {
      ScoutView.showPlan(result.plan);
    }
    return result;
  }

  /**
   * Add a hackathon to the shortlist kept in this browser. Undo with removeFromShortlist.
   *
   * :param id: The hackathon id.
   * :return: {ok, shortlist} or {ok: false, reason}.
   */
  async addToShortlist(id) {
    const data = await this.load();
    const key = String(id);
    if (!data.byId.has(key)) {
      return { ok: false, reason: `No hackathon with id ${id}.` };
    }
    if (!this.shortlist.includes(key)) {
      this.shortlist.push(key);
      this.changedShortlist();
    }
    return { ok: true, shortlist: this.shortlistState() };
  }

  /**
   * Remove a hackathon from the shortlist.
   *
   * :param id: The hackathon id.
   * :return: {ok, shortlist} or {ok: false, reason}.
   */
  async removeFromShortlist(id) {
    await this.load();
    const key = String(id);
    if (!this.shortlist.includes(key)) {
      return { ok: false, reason: `Hackathon ${id} is not on the shortlist.` };
    }
    this.shortlist = this.shortlist.filter((x) => x !== key);
    this.changedShortlist();
    return { ok: true, shortlist: this.shortlistState() };
  }

  /**
   * Put a hackathon on the shortlist or take it off: the assistant's one shortlist action.
   *
   * :param id: The hackathon id.
   * :param shortlisted: true to add, false to remove.
   */
  setShortlisted(id, shortlisted) {
    return shortlisted ? this.addToShortlist(id) : this.removeFromShortlist(id);
  }

  shortlistState() {
    return {
      version: this.shortlistVersion,
      hackathons: this.shortlist.map((id) => ({ id, name: this.data.byId.get(id).name })),
    };
  }

  changedShortlist() {
    this.shortlistVersion++;
    try {
      globalThis.localStorage?.setItem(ScoutPage.STORAGE_KEY, JSON.stringify(this.shortlist));
    } catch {
      // Private mode or no storage: the shortlist lasts for this visit only.
    }
    ScoutView.showShortlist(this);
  }

  static loadShortlist() {
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(ScoutPage.STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.map(String) : [];
    } catch {
      return [];
    }
  }
}

/**
 * Draws the page. Every function tolerates a missing element, so tests and a partial page
 * still work.
 */
class ScoutView {
  static el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") node.className = value;
      else if (key === "on") for (const [event, fn] of Object.entries(value)) node.addEventListener(event, fn);
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    for (const child of children.flat()) {
      if (child !== null && child !== undefined && child !== false) node.append(child);
    }
    return node;
  }

  /** Append children, skipping null, undefined and false. */
  static fill(node, ...children) {
    for (const child of children.flat()) {
      if (child !== null && child !== undefined && child !== false) node.append(child);
    }
  }

  static clear(node) {
    while (node.firstChild) node.firstChild.remove();
  }

  static when(iso) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  }

  static left(days) {
    return days < 1 ? `${Math.max(0, Math.round(days * 24))} h` : `${days.toFixed(days < 10 ? 1 : 0)} days`;
  }

  static showFilters(query) {
    const form = document.querySelector("#filters");
    if (!form) return;
    form.elements.skills.value = (Array.isArray(query.skills) ? query.skills : ScoutData.words(query.skills)).join(", ");
    form.elements.theme.value = query.themes?.[0] || "";
    form.elements.minPrize.value = query.minPrizeUsd ?? "";
    form.elements.maxDays.value = query.maxDaysLeft ?? "";
    form.elements.sort.value = query.sort || "best_match";
    form.elements.includeCheck.checked = Boolean(query.includeCheck);
    form.elements.includeStudentOnly.checked = Boolean(query.includeStudentOnly);
  }

  static showResults(result, page) {
    const list = document.querySelector("#results");
    const count = document.querySelector("#result-count");
    if (!list) return;
    ScoutView.clear(list);
    if (count) count.textContent = `${result.total} open hackathon${result.total === 1 ? "" : "s"} match. Showing ${result.results.length}.`;
    for (const h of result.results) {
      list.append(ScoutView.el("li", { class: `card ${h.status}` },
        ScoutView.el("div", { class: "card-top" },
          ScoutView.el("span", { class: "score", title: "Match score out of 100" }, String(h.score)),
          ScoutView.el("h3", {}, ScoutView.el("a", { href: h.url, target: "_blank", rel: "noopener" }, h.name)),
        ),
        ScoutView.el("p", { class: "meta" },
          `${h.host} · ${h.prizeText} · ${h.participants ?? "?"} registered · `,
          ScoutView.el("strong", { class: h.daysLeft <= 7 ? "soon" : "" }, `${ScoutView.left(h.daysLeft)} left`),
          ` (${ScoutView.when(h.deadline)}${h.deadlineChecked ? "" : ", estimated"})`,
        ),
        ScoutView.el("p", { class: "themes" }, h.themes.join(" · ")),
        h.why.length ? ScoutView.el("p", { class: "why" }, h.why.join(" ")) : null,
        h.flags.length ? ScoutView.el("p", { class: "flags" }, `Check first: ${h.flags.join(" ")}`) : null,
        ScoutView.el("div", { class: "actions" },
          ScoutView.el("button", { type: "button", on: { click: () => page.details(h.id) } }, "Details"),
          ScoutView.el("button", { type: "button", on: { click: () => page.plan(h.id, 10) } }, "Plan my entry"),
          page.shortlist.includes(h.id)
            ? ScoutView.el("button", { type: "button", class: "quiet", on: { click: () => page.removeFromShortlist(h.id).then(() => ScoutView.showResults(result, page)) } }, "Remove from shortlist")
            : ScoutView.el("button", { type: "button", class: "quiet", on: { click: () => page.addToShortlist(h.id).then(() => ScoutView.showResults(result, page)) } }, "Shortlist"),
        ),
      ));
    }
    if (!result.results.length) {
      list.append(ScoutView.el("li", { class: "empty" }, "Nothing matches. Try fewer filters, or tick \"Include ones to check\"."));
    }
  }

  static showDetails(h, page) {
    const box = document.querySelector("#details");
    if (!box) return;
    ScoutView.clear(box);
    box.hidden = false;
    ScoutView.fill(box, 
      ScoutView.el("h2", { tabIndex: -1 }, h.name),
      ScoutView.el("p", {}, ScoutView.el("a", { href: h.url, target: "_blank", rel: "noopener" }, "Hackathon page"), " · ",
        ScoutView.el("a", { href: h.rulesUrl, target: "_blank", rel: "noopener" }, "Official rules")),
      ScoutView.el("dl", {},
        ScoutView.el("dt", {}, "Host"), ScoutView.el("dd", {}, h.host),
        ScoutView.el("dt", {}, "Prize"), ScoutView.el("dd", {}, `${h.prizeText}${h.cashNote ? `. ${h.cashNote}` : ""}`),
        ScoutView.el("dt", {}, "Deadline"), ScoutView.el("dd", {}, `${ScoutView.when(h.deadline)} (${ScoutView.left(h.daysLeft)} left). ${h.deadlineSource}`),
        ScoutView.el("dt", {}, "Registered"), ScoutView.el("dd", {}, String(h.participants ?? "unknown")),
        ScoutView.el("dt", {}, "Themes"), ScoutView.el("dd", {}, h.themes.join(", ") || "—"),
        ScoutView.el("dt", {}, "Who can enter"), ScoutView.el("dd", {}, h.eligibility || "Not checked yet. Read the rules."),
      ),
      h.requirements.length ? ScoutView.el("h3", {}, "What to submit (checked)") : null,
      h.requirements.length ? ScoutView.el("ul", {}, h.requirements.map((r) => ScoutView.el("li", {}, r))) : null,
      h.flags.length ? ScoutView.el("p", { class: "flags" }, `Check first: ${h.flags.join(" ")}`) : null,
      ScoutView.el("h3", {}, "Check on the rules page"),
      ScoutView.el("ul", {}, h.checkOnRulesPage.map((r) => ScoutView.el("li", {}, r))),
      ScoutView.el("button", { type: "button", on: { click: () => page.plan(h.id, 10) } }, "Plan my entry"),
    );
    box.querySelector("h2").focus();
  }

  static showPlan(plan) {
    const box = document.querySelector("#plan");
    if (!box) return;
    ScoutView.clear(box);
    box.hidden = false;
    ScoutView.fill(box, 
      ScoutView.el("h2", { tabIndex: -1 }, `Plan: ${plan.hackathon}`),
      ScoutView.el("p", {}, `${ScoutView.left(plan.daysLeft)} left, about ${plan.hoursAvailable} hours at 10 a week. ${plan.fit}`),
      ScoutView.el("ol", {}, plan.steps.map((s) => ScoutView.el("li", {}, ScoutView.el("strong", {}, ScoutView.when(s.by)), ` · ${s.step}`))),
    );
    box.querySelector("h2").focus();
  }

  static showShortlist(page) {
    const list = document.querySelector("#shortlist");
    if (!list || !page.data) return;
    ScoutView.clear(list);
    if (!page.shortlist.length) {
      list.append(ScoutView.el("li", { class: "empty" }, "Nothing yet. Use \"Shortlist\" on a result, or ask the assistant."));
      return;
    }
    for (const id of page.shortlist) {
      const h = page.data.byId.get(id);
      list.append(ScoutView.el("li", {},
        ScoutView.el("a", { href: h.url, target: "_blank", rel: "noopener" }, h.name),
        ` · ${ScoutView.left(page.data.daysLeft(h))} left `,
        ScoutView.el("button", { type: "button", class: "quiet", on: { click: () => page.removeFromShortlist(id) } }, "Remove"),
      ));
    }
  }

  static readFilters(form) {
    const num = (v) => (v === "" ? undefined : Number(v));
    return {
      skills: ScoutData.words(form.elements.skills.value),
      themes: form.elements.theme.value ? [form.elements.theme.value] : [],
      minPrizeUsd: num(form.elements.minPrize.value),
      maxDaysLeft: num(form.elements.maxDays.value),
      sort: form.elements.sort.value,
      includeCheck: form.elements.includeCheck.checked,
      includeStudentOnly: form.elements.includeStudentOnly.checked,
    };
  }

  /** Wire the page's own controls and show the first results. */
  static async start(page) {
    const status = document.querySelector("#data-status");
    try {
      const data = await page.load();
      const form = document.querySelector("#filters");
      const theme = form?.elements.theme;
      for (const t of data.themes()) theme?.append(new Option(t, t));
      form?.addEventListener("submit", (event) => {
        event.preventDefault();
        page.search(ScoutView.readFilters(form));
      });
      const s = data.summary();
      if (status) status.textContent = `${s.openCount} open online hackathons, ${s.closingWithin7Days} closing within 7 days. Data updated ${ScoutView.when(s.dataUpdatedAt)} from the Devpost public listing. ${s.rejectedCount} were left out as not genuine.`;
      ScoutView.showShortlist(page);
      await page.search({ skills: [], sort: "best_match", limit: 10 });
    } catch (error) {
      if (status) status.textContent = "The hackathon list could not load. Reload the page to try again.";
      console.error(error);
    }
  }
}

/**
 * The module's export: one page object, shared by the page and site-actions.js.
 */
export class App {
  static page = new ScoutPage();
}

if (typeof window !== "undefined" && typeof document !== "undefined" && document.querySelector?.("#filters")) {
  ScoutView.start(App.page);
}
