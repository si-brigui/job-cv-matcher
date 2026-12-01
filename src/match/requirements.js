import { splitLines, findSkillsInLine } from "./extract";
import { SKILL_BY_ID } from "./skills";

export const WEIGHTS = { must: 3, task: 2, nice: 1, other: 1.5 };
export const SOFT_FACTOR = 0.5;

const HEADERS = [
  {
    kind: "nice",
    re: /\b(nice to have|nice-to-have|bonus|a plus|preferred|wünschenswert|von vorteil|idealerweise|wäre schön|optional|plus points?)\b/i,
  },
  {
    kind: "must",
    re: /\b(requirements|your profile|what you bring|must[- ]haves?|qualifications|who you are|we expect|dein profil|ihr profil|anforderungen|das bringst du mit|das bringen sie mit|voraussetzungen|qualifikationen|was du mitbringst|was sie mitbringen)\b/i,
  },
  {
    kind: "task",
    re: /\b(responsibilities|your tasks|what you('ll| will) do|your role|the role|deine aufgaben|ihre aufgaben|aufgabenbereich|das erwartet dich|was dich erwartet)\b/i,
  },
  {
    kind: "offer",
    re: /\b(we offer|benefits|what we offer|about us|wir bieten|das bieten wir|über uns|unser angebot)\b/i,
  },
];

const NICE_CUES = /\b(nice to have|is a plus|a plus|bonus|preferred|ideally|optionally|wünschenswert|von vorteil|idealerweise|gerne auch|optional|first experience|erste erfahrung(en)?)\b/i;
const MUST_CUES = /\b(must|required|essential|mandatory|you have|solid|strong|proven|zwingend|erforderlich|setzen .* voraus|sehr gute|fundierte|sicherer umgang)\b/i;
const ALTERNATIVE = /\b(or|oder|bzw)\b/i;

function headerKind(line) {
  if (line.length > 80) return null;
  for (const h of HEADERS) if (h.re.test(line)) return h.kind;
  return null;
}

function lineKind(line, section) {
  if (NICE_CUES.test(line)) return "nice";
  if (section === "other" && MUST_CUES.test(line)) return "must";
  return section;
}

function clauses(line) {
  return line.split(/,|;|\s+–\s+/).map((c) => c.trim()).filter(Boolean);
}

export function classifyLines(text) {
  let section = "other";
  const lines = [];
  for (const line of splitLines(text)) {
    const header = headerKind(line);
    if (header && findSkillsInLine(line).length === 0) {
      section = header;
      continue;
    }
    if (section === "offer") continue;
    const kind = lineKind(line, section);
    const parts = NICE_CUES.test(line) && clauses(line).length > 1 ? clauses(line) : [line];
    const groups = parts
      .map((part) => ({
        kind: parts.length > 1 ? lineKind(part, section) : kind,
        skills: findSkillsInLine(part),
        alternatives: ALTERNATIVE.test(part),
      }))
      .filter((g) => g.skills.length > 0);
    lines.push({ line, kind, skills: groups.flatMap((g) => g.skills), groups });
  }
  return lines;
}

function weightOf(kind, ids) {
  const soft = ids.every((id) => SKILL_BY_ID.get(id).category === "Soft skills");
  return WEIGHTS[kind] * (soft ? SOFT_FACTOR : 1);
}

function splitAlternatives(group) {
  if (!group.alternatives || group.skills.length < 2) return group.skills.map((id) => [id]);
  const byCategory = new Map();
  for (const id of group.skills) {
    const cat = SKILL_BY_ID.get(id).category;
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat).push(id);
  }
  return [...byCategory.values()];
}

export function jobRequirements(text) {
  const requirements = new Map();
  const seen = new Set();
  for (const { line, groups } of classifyLines(text)) {
    for (const group of groups) {
      for (const ids of splitAlternatives(group)) {
        const fresh = ids.filter((id) => !seen.has(id));
        if (fresh.length === 0) {
          for (const id of ids) {
            const key = [...requirements.keys()].find((k) => k.split("|").includes(id));
            const current = requirements.get(key);
            const weight = weightOf(group.kind, current.ids);
            if (weight > current.weight) requirements.set(key, { ...current, kind: group.kind, weight, line });
          }
          continue;
        }
        fresh.forEach((id) => seen.add(id));
        requirements.set(fresh.join("|"), {
          id: fresh.join("|"),
          ids: fresh,
          kind: group.kind,
          weight: weightOf(group.kind, fresh),
          line,
        });
      }
    }
  }
  return [...requirements.values()];
}
