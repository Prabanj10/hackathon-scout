// Argument schemas for Hackathon Scout's actions, shared by the page's actions
// (site-actions.js) and the ones other agent sites call (bridge/bridge-actions.js).
import { ScoutData } from "./scout-data.js";

/** The search filters, shared by the page's action and the bridge's (bridge/bridge-actions.js). */
export const SEARCH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    skills: {
      type: "array",
      maxItems: 12,
      items: { type: "string", maxLength: 40 },
      description: "The visitor's skills or interests, one per item, such as \"javascript\", \"web\", \"ai\", \"voice\". Leave out if they gave none.",
    },
    themes: {
      type: "array",
      maxItems: 5,
      items: { type: "string", maxLength: 60 },
      description: "Only hackathons with one of these exact theme names from website_get_scout_state.",
    },
    text: { type: "string", maxLength: 80, description: "Words to find in the name, host or themes, such as a sponsor name." },
    minPrizeUsd: { type: "integer", minimum: 0, description: "Smallest total prize in US dollars (rough conversion for other currencies)." },
    minDaysLeft: { type: "number", minimum: 0, description: "Only hackathons with at least this many days left." },
    maxDaysLeft: { type: "number", minimum: 0, description: "Only hackathons closing within this many days." },
    includeCheck: { type: "boolean", description: "Also include hackathons marked \"check\" (non-cash or small prizes, few entrants). Default false." },
    includeStudentOnly: { type: "boolean", description: "Also include ones limited to students or an age range. Default false; set true only if the visitor says they are a student." },
    sort: { type: "string", enum: ScoutData.SORTS, description: "best_match (default), deadline, prize or fewest_entrants." },
    limit: { type: "integer", minimum: 1, maximum: ScoutData.MAX_RESULTS, description: "How many results, 10 by default." },
  },
};

/** A hackathon id argument. */
export const ID_SCHEMA = {
  type: "string",
  maxLength: 20,
  description: "A hackathon id from website_search_hackathons results.",
};
