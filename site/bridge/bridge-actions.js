// The actions Hackathon Scout shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site's network, the bridge loads it in a hidden frame on this site's origin,
// which has no page. Only the names in the manifest's "actions.agentTools" reach a
// partner's agents.
import { ScoutData } from "../js/scout-data.js";
import { SEARCH_SCHEMA, ID_SCHEMA } from "../js/action-schemas.js";

/**
 * Shares the three reads with every site: searching the list, one hackathon's details,
 * and an entry plan. They return only what the public page shows, so any agent site on
 * the web may call them. The shortlist is not shared: it belongs to a visitor of this site.
 */
class BridgeActions {
  /** Every site on the web: these reads return only public listing data. */
  static EVERY_SITE = ["*"];

  /** The data, loaded once per frame. */
  static data = null;

  static registerActions(actions) {
    actions.register(BridgeActions.searchAction());
    actions.register(BridgeActions.detailsAction());
    actions.register(BridgeActions.planAction());
  }

  static async load() {
    if (!BridgeActions.data) {
      BridgeActions.data = ScoutData.load();
    }
    return BridgeActions.data;
  }

  static searchAction() {
    return {
      name: "search_hackathons",
      description: "Search the open online hackathons and rank them. Returns ok, total and results: each with id, name, host, url, prizeText, prizeUsd, cashNote, deadline (ISO, UTC), deadlineChecked, daysLeft, participants, themes, status, flags, eligibility, score (0-100) and why. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: SEARCH_SCHEMA,
      execute: async (args) => (await BridgeActions.load()).search(args),
    };
  }

  static detailsAction() {
    return {
      name: "get_hackathon",
      description: "Read one hackathon's full record: links to its page and official rules, host, prize, deadline and where it comes from, participants, themes, who can enter and what to submit where checked by hand, flags, and what to check on the rules page. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", additionalProperties: false, required: ["id"], properties: { id: ID_SCHEMA } },
      execute: async (args) => (await BridgeActions.load()).details(args.id),
    };
  }

  static planAction() {
    return {
      name: "plan_entry",
      description: "Make a dated plan from now to one hackathon's deadline: steps with a \"by\" date (ISO, UTC), the hours available at the given pace, and whether that is enough. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: ID_SCHEMA,
          hoursPerWeek: { type: "integer", minimum: 1, maximum: 80, description: "Hours a week the visitor can give. 10 if not given." },
        },
      },
      execute: async (args) => (await BridgeActions.load()).plan(args.id, args.hoursPerWeek ?? 10),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
