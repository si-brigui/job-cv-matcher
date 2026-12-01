import { SKILLS } from "./skills";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function compile(skill) {
  const insensitive = skill.aliases.map(
    (a) => new RegExp(`(?<![\\p{L}\\p{N}+#.])${escape(a)}(?![\\p{L}\\p{N}+#]|\\.\\p{L})`, "iu")
  );
  const sensitive = (skill.caseSensitive ?? []).map(
    (a) => new RegExp(`(?<![\\p{L}\\p{N}+#&./-])${escape(a)}(?![\\p{L}\\p{N}+#&/-]|\\.\\p{L})`, "u")
  );
  const lowerAliases = skill.caseSensitive ? insensitive.slice(1) : insensitive;
  return [...lowerAliases, ...sensitive];
}

const PATTERNS = SKILLS.map((s) => ({ skill: s, patterns: compile(s) }));

export function splitLines(text) {
  return text
    .split(/\r?\n|(?<=[.;!?])\s+(?=[A-ZÄÖÜ•\-–*])|\s+[•·▪–]\s+/)
    .map((l) => l.replace(/^[\s•·▪*\-–]+/, "").trim())
    .filter((l) => l.length > 1);
}

export function findSkillsInLine(line) {
  const found = [];
  for (const { skill, patterns } of PATTERNS) {
    if (patterns.some((re) => re.test(line))) found.push(skill.id);
  }
  return found;
}

export function extractSkills(text) {
  const result = new Map();
  for (const line of splitLines(text)) {
    for (const id of findSkillsInLine(line)) {
      if (!result.has(id)) result.set(id, []);
      result.get(id).push(line);
    }
  }
  return result;
}

const YEAR_PATTERNS = [
  /(\d+)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?(?:\s+\w+){0,3}\s+experience/i,
  /(?:at least|minimum(?: of)?)\s+(\d+)\s+years?/i,
  /(?:mindestens|min\.)\s+(\d+)\s+jahre?/i,
  /(\d+)\s*\+?\s*jahre?\s+(?:\w+\s+){0,3}(?:berufserfahrung|erfahrung)/i,
];

export function requiredYears(text) {
  let best = null;
  for (const line of splitLines(text)) {
    for (const re of YEAR_PATTERNS) {
      const m = line.match(re);
      if (m) {
        const years = Number(m[1]);
        if (years > 0 && years < 30 && (best === null || years > best.years)) best = { years, line };
      }
    }
  }
  return best;
}
