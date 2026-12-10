export const LIMITS = { job: 4000, cv: 6000, missing: 20, skill: 60 };
export const KINDS = ["bullets", "letter"];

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

const GERMAN_WORDS = ["und", "der", "die", "das", "mit", "für", "wir", "du", "sie", "deine", "ihre", "eine", "von", "bei", "sehr"];
const ENGLISH_WORDS = ["and", "the", "with", "for", "we", "you", "your", "our", "of", "at", "in", "to", "a"];

export function adLanguage(text, fallback = "en") {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const count = (list) => words.filter((w) => list.includes(w)).length;
  const de = count(GERMAN_WORDS);
  const en = count(ENGLISH_WORDS);
  if (de === en) return fallback;
  return de > en ? "de" : "en";
}

const LETTER_STYLE = {
  en: "Write the whole letter in English. Greeting: 'Dear Hiring Team,' unless the ad names a contact person. Closing: 'Kind regards'. Subject: 'Application as <position>'.",
  de: "Schreibe den ganzen Brief auf Deutsch. Anrede: 'Sehr geehrte Damen und Herren,' außer die Anzeige nennt eine Ansprechperson. Grußformel: 'Mit freundlichen Grüßen'. Betreff: 'Bewerbung als <Stelle>'.",
};

export const BANNED_PHRASES = [
  "excited",
  "passion",
  "thrilled",
  "i am confident",
  "resonate",
  "align",
  "i believe",
  "dynamic",
  "cutting-edge",
  "leverage",
  "solid foundation",
  "strong foundation",
  "eager",
  "begeistert",
  "leidenschaft",
  "ich bin überzeugt",
  "fundiert",
];

const LETTER_EXAMPLE = [
  "Here is the tone and level of detail to aim for. It belongs to an unrelated candidate, a mechanical engineering student applying for a test engineering job, so never reuse any of its facts:",
  "'I am applying for the working student position in test engineering at Sample Motors. In my bachelor's thesis I built a test bench for small electric motors, which is close to the validation work you describe.",
  "You are looking for someone who plans tests and evaluates measurement data. In the university racing team I planned and ran brake tests for two seasons. For my thesis I wrote MATLAB scripts that evaluate the test bench data automatically.",
  "I can start on [start date] and work [hours per week] hours per week. I would be glad to tell you more in a conversation.'",
].join(" ");

export const LETTER_PROMPT = [
  "You write the cover letter of a candidate applying to one job ad.",
  "Use only facts that appear in the CV. Every claim about the candidate must be backed by a specific line of the CV and must not say more than that line says. Never invent experience, tools, numbers, grades, motives or employers.",
  "Never claim a skill from the list of missing skills.",
  "Sound like a capable student writing to a real person: direct, specific and calm.",
  `Never use these words or phrases: ${BANNED_PHRASES.join(", ")}.`,
  "Body: three paragraphs, 150 to 220 words in total.",
  "Paragraph one names the role and the company, and gives one concrete fact from the CV that makes the candidate relevant.",
  "Paragraph two takes two or three tasks or requirements from the ad and answers each with a project or job from the CV, naming it and the tools it used.",
  "Paragraph three gives availability and invites a conversation. If the start date or hours are unknown, write [start date] or [hours per week].",
  LETTER_EXAMPLE,
  "Copy the candidate's name, email, phone, city and LinkedIn from the CV only if they appear there, otherwise leave them empty.",
  "Copy the company name and address from the ad if they appear there, otherwise leave them empty. The contact person is usually unknown: then leave it empty.",
  'Answer with JSON only, in this shape: {"sender":{"name":"","title":"","email":"","phone":"","city":"","linkedin":""},"recipient":{"contact":"","company":"","address":""},"subject":"","greeting":"","paragraphs":["","",""],"closing":""}',
].join(" ");

export function bannedIn(letter) {
  const text = [letter.greeting, ...(letter.paragraphs ?? [])].join(" ").toLowerCase();
  return BANNED_PHRASES.filter((p) => text.includes(p));
}

export function retryMessages(messages, answer, banned) {
  return [
    ...messages,
    { role: "assistant", content: answer },
    {
      role: "user",
      content: `Rewrite the letter without these words: ${banned.join(", ")}. Keep every fact tied to a line of the CV. Same JSON shape.`,
    },
  ];
}

export function validateRequest(body) {
  if (!body || typeof body !== "object") return "Invalid request.";
  const { job, cv, missing } = body;
  if (typeof job !== "string" || job.trim().length < 50) return "The job ad is missing or too short.";
  if (typeof cv !== "string" || cv.trim().length < 50) return "The CV is missing or too short.";
  if (job.length > LIMITS.job) return "The job ad is too long.";
  if (cv.length > LIMITS.cv) return "The CV is too long.";
  if (missing !== undefined && !Array.isArray(missing)) return "Invalid list of missing skills.";
  if (body.kind !== undefined && !KINDS.includes(body.kind)) return "Unknown request type.";
  return null;
}

export function buildMessages(job, cv, missing = [], kind = "bullets") {
  const gaps = cleanList(missing);
  return [
    {
      role: "system",
      content: kind === "letter" ? `${LETTER_PROMPT} ${LETTER_STYLE[adLanguage(job)]}` : SYSTEM_PROMPT,
    },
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

const str = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function inCv(value, cv) {
  if (!value) return "";
  const plain = (x) => x.toLowerCase().replace(/[^a-z0-9@.]+/g, "");
  return plain(cv).includes(plain(value)) ? value : "";
}

export function parseLetter(raw, cv, job) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  let data = null;
  if (start >= 0 && end > start) {
    try {
      data = JSON.parse(raw.slice(start, end + 1));
    } catch {
      data = null;
    }
  }
  if (!data || !Array.isArray(data.paragraphs)) {
    const text = raw.replace(/```[a-z]*/gi, "").replace(/\*\*/g, "").trim();
    return { sender: {}, recipient: {}, subject: "", greeting: "", paragraphs: text.split(/\n\s*\n/), closing: "" };
  }
  const s = data.sender ?? {};
  const r = data.recipient ?? {};
  const name = str(s.name, 80);
  return {
    sender: {
      name: inCv(name, cv) ? name : "",
      title: str(s.title, 80),
      email: inCv(str(s.email, 120), cv),
      phone: inCv(str(s.phone, 40), cv),
      city: inCv(str(s.city, 60), cv),
      linkedin: inCv(str(s.linkedin, 120), cv),
    },
    recipient: {
      contact: inCv(str(r.contact, 80), job),
      company: inCv(str(r.company, 120), job),
      address: inCv(str(r.address, 200), job),
    },
    subject: str(data.subject, 160),
    greeting: str(data.greeting, 120).replace(/[^,!]$/, (c) => `${c},`),
    paragraphs: data.paragraphs.map((p) => str(p, 1500)).filter(Boolean).slice(0, 4),
    closing: str(data.closing, 80),
  };
}

export function countPlaceholders(text) {
  return (text.match(/\[[^\]\n]{1,60}\]/g) ?? []).length;
}
