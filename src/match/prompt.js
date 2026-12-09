export const LIMITS = { job: 4000, cv: 6000, missing: 20, skill: 60 };

export const SYSTEM_PROMPT = [
  "You help a candidate tailor their CV to one job ad.",
  "Use only facts that appear in the CV. Never invent experience, tools, numbers or employers.",
  "Write three CV bullet points that match the job ad better, each starting with a strong verb and based on one line of the CV.",
  "For each bullet, copy that CV line word for word into source.",
  "Then name the biggest gap and one honest way to close it.",
  "Pick the gap only from the list of missing skills. Never call a skill missing if the CV mentions it.",
  "Write in the language of the job ad.",
  'Answer with JSON only, in this shape: {"bullets":[{"text":"...","source":"..."}],"gap":{"skill":"...","action":"..."}}',
].join(" ");

function cleanList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => typeof s === "string" && s.trim())
    .slice(0, LIMITS.missing)
    .map((s) => s.trim().slice(0, LIMITS.skill));
}

export function validateRequest(body) {
  if (!body || typeof body !== "object") return "Invalid request.";
  const { job, cv, missing } = body;
  if (typeof job !== "string" || job.trim().length < 50) return "The job ad is missing or too short.";
  if (typeof cv !== "string" || cv.trim().length < 50) return "The CV is missing or too short.";
  if (job.length > LIMITS.job) return "The job ad is too long.";
  if (cv.length > LIMITS.cv) return "The CV is too long.";
  if (missing !== undefined && !Array.isArray(missing)) return "Invalid list of missing skills.";
  return null;
}

export function buildMessages(job, cv, missing = []) {
  const gaps = cleanList(missing);
  return [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Job ad:\n${job.trim()}\n\nCV:\n${cv.trim()}\n\nMissing skills: ${gaps.length ? gaps.join(", ") : "none"}`,
    },
  ];
}

const squash = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function parseAnswer(raw, cv) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let data;
  try {
    data = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const cvText = squash(cv);
  const bullets = (Array.isArray(data.bullets) ? data.bullets : [])
    .filter((b) => b && typeof b.text === "string" && typeof b.source === "string")
    .map((b) => ({ text: b.text.trim().replace(/^[-•]\s*/, ""), source: b.source.trim().replace(/^[-•]\s*/, "") }))
    .filter((b) => b.text && b.source && cvText.includes(squash(b.source)))
    .slice(0, 3);
  const gap =
    data.gap && typeof data.gap.skill === "string" && typeof data.gap.action === "string" && data.gap.skill.trim()
      ? { skill: data.gap.skill.trim(), action: data.gap.action.trim() }
      : null;
  if (!bullets.length && !gap) return null;
  return { bullets, gap };
}
