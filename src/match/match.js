import { SKILL_BY_ID } from "./skills";
import { extractSkills, requiredYears } from "./extract";
import { jobRequirements } from "./requirements";
import { keywordGaps } from "./keywords";

export const CREDIT = { match: 1, related: 0.5, missing: 0 };

function evaluate(req, cvSkills) {
  const skills = req.ids.map((id) => SKILL_BY_ID.get(id));
  const name = skills.map((s) => s.name).join(" or ");
  const base = { ...req, skills, skill: skills[0], name, soft: skills[0].category === "Soft skills" };

  const direct = skills.find((s) => cvSkills.has(s.id));
  if (direct) return { ...base, status: "match", matched: direct, evidence: cvSkills.get(direct.id)[0] };

  for (const s of skills) {
    const relatedId = s.related.find((r) => cvSkills.has(r));
    if (relatedId) {
      return {
        ...base,
        status: "related",
        via: SKILL_BY_ID.get(relatedId),
        evidence: cvSkills.get(relatedId)[0],
      };
    }
  }
  return { ...base, status: "missing" };
}

export function matchJob(jobText, cvText) {
  const requirements = jobRequirements(jobText);
  const cvSkills = extractSkills(cvText);
  const items = requirements.map((req) => evaluate(req, cvSkills));

  const total = items.reduce((s, i) => s + i.weight, 0);
  const earned = items.reduce((s, i) => s + i.weight * CREDIT[i.status], 0);
  const score = total === 0 ? 0 : Math.round((earned / total) * 100);

  const mustItems = items.filter((i) => i.kind === "must");
  const requested = new Set(requirements.flatMap((r) => r.ids));
  const extras = [...cvSkills.keys()]
    .filter((id) => !requested.has(id))
    .map((id) => SKILL_BY_ID.get(id))
    .filter((s) => s.category !== "Languages" && s.category !== "Soft skills");

  const order = { must: 0, task: 1, other: 2, nice: 3 };
  return {
    score,
    items: items.sort((a, b) => order[a.kind] - order[b.kind] || b.weight - a.weight || a.name.localeCompare(b.name)),
    counts: {
      match: items.filter((i) => i.status === "match").length,
      related: items.filter((i) => i.status === "related").length,
      missing: items.filter((i) => i.status === "missing").length,
      must: mustItems.length,
      mustCovered: mustItems.filter((i) => i.status === "match").length,
    },
    extras,
    years: requiredYears(jobText),
    keywords: keywordGaps(jobText, cvText),
  };
}

export function verdict(score) {
  if (score >= 75) return { label: "Strong match", tone: "good" };
  if (score >= 50) return { label: "Good match with gaps", tone: "ok" };
  if (score >= 30) return { label: "Partial match", tone: "warn" };
  return { label: "Weak match", tone: "bad" };
}
