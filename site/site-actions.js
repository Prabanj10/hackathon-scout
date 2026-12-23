// Registers Hackathon Scout's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method on App.page, the page object js/scout.js exports, so the
// assistant and the page's own controls share one set of rules. This module imports
// js/scout.js by the same URL index.html loads it from, so both use the same page state.
import { App } from "./js/scout.js";
import { SEARCH_SCHEMA, ID_SCHEMA } from "./js/action-schemas.js";

/**
 * Describes the page's operations as actions the agents can call. The runtime checks
 * arguments against inputSchema before execute runs. Operations refuse bad input by
 * returning {ok: false, reason} and change nothing then.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.detailsAction());
    actions.register(SiteActions.planAction());
    actions.register(SiteActions.shortlistAction());
  }

  static readStateAction() {
    return {
      name: "get_scout_state",
      description: "Read today's date and time, when the hackathon data was updated and from where, how many hackathons are open, the theme names, the sort orders, the caveats to tell visitors, and the visitor's shortlist. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static searchAction() {
    return {
      name: "search_hackathons",
      description: "Search the open online hackathons and rank them for the visitor. Returns ok, total and results: each with id, name, host, url, prizeText, prizeUsd, cashNote, deadline (ISO, UTC), deadlineChecked, daysLeft, participants, themes, status, flags, eligibility, score (0-100) and why. Also shows the results on the page. Changes nothing else.",
      effect: "read",
      inputSchema: SEARCH_SCHEMA,
      execute: (args) => App.page.search(args),
    };
  }

  static detailsAction() {
    return {
      name: "get_hackathon",
      description: "Read one hackathon's full record: links to its page and official rules, host, prize and cash note, deadline and where it comes from, participants, themes, who can enter and what to submit (where checked by hand), flags, and what to check on the rules page. Also shows it on the page.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["id"], properties: { id: ID_SCHEMA } },
      execute: (args) => App.page.details(args.id),
    };
  }

  static planAction() {
    return {
      name: "plan_entry",
      description: "Make a dated plan from now to one hackathon's deadline: steps with a \"by\" date (ISO, UTC), the hours the visitor has at their pace, and whether that is enough. It aims to submit a day early. Also shows it on the page. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: ID_SCHEMA,
          hoursPerWeek: { type: "integer", minimum: 1, maximum: 80, description: "Hours a week the visitor said they can give. 10 if they did not say." },
        },
      },
      execute: (args) => App.page.plan(args.id, args.hoursPerWeek ?? 10),
    };
  }

  static shortlistAction() {
    return {
      name: "set_shortlisted",
      description: "Call it only when the visitor asks. Puts a hackathon on the shortlist kept in this browser (shortlisted true) or takes it off (false); calling it again the other way undoes it. Returns the shortlist with its version, or ok false with a reason. Does not register for the hackathon.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "shortlisted"],
        properties: {
          id: ID_SCHEMA,
          shortlisted: { type: "boolean", description: "true to put it on the shortlist, false to take it off." },
        },
      },
      execute: (args) => App.page.setShortlisted(args.id, args.shortlisted),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
