// Online backup for Dingers Career. One address, POST /api/dingers/career, with the same requests and answers as the study
// tool's private sync (worker/study.js explains them). Backups live in their own instance of that Durable Object.
//
// A backup arrives already locked with a key made from the player's private link (wip/dingers/js/career-sync.js). The link's
// code is never sent here, so a career can't be read, or found again for someone who has lost both their link and their save.
import { handleCopies } from "./study.js";

// a 20-year career is about 140 KB as text and well under 60 KB once packed and locked
export const LIMITS = { bytes: 200_000, copies: 4000, newPerDay: 10, keepDays: 400 };
export const handleCareer = (request, env) => handleCopies(request, env, "dingers-career", LIMITS);
