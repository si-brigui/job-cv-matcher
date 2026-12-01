export const LIMITS = { job: 4000, cv: 6000 };

export const SYSTEM_PROMPT = [
  "You help a candidate tailor their CV to one job ad.",
  "Use only facts that appear in the CV. Never invent experience, tools, numbers or employers.",
  "Return three improved CV bullet points that match the job ad better, each starting with a strong verb,",
  "then one sentence on the biggest gap and how to close it honestly.",
  "Write in the language of the job ad. Use plain text, one bullet per line starting with '- '.",
].join(" ");

export function validateRequest(body) {
  if (!body || typeof body !== "object") return "Invalid request.";
  const { job, cv } = body;
  if (typeof job !== "string" || job.trim().length < 50) return "The job ad is missing or too short.";
  if (typeof cv !== "string" || cv.trim().length < 50) return "The CV is missing or too short.";
  if (job.length > LIMITS.job) return "The job ad is too long.";
  if (cv.length > LIMITS.cv) return "The CV is too long.";
  return null;
}

export function buildMessages(job, cv) {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `Job ad:\n${job.trim()}\n\nCV:\n${cv.trim()}` },
  ];
}
