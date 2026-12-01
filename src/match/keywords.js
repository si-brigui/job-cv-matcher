import { findSkillsInLine } from "./extract";

const STOP = new Set(
  (
    "a an and are as at be been but by can do for from has have how if in into is it its of on or our so than that the " +
    "their them then there these they this to was we were what when where which who will with you your about all also any " +
    "both each more most other some such only very just us new work working team teams company role job position candidate " +
    "experience skills knowledge years year ability strong good great well able looking join including within across using " +
    "der die das den dem des ein eine einen einem einer und oder aber auch als am an auf aus bei bis da dass du durch er es " +
    "für hat ich ihr im in ist kann mit nach nicht noch nur sich sie sind so über um uns unter von vor wie wir wird zu zum zur " +
    "dein deine deinen ihre ihren sowie gute sehr erste ersten bereich bereichen kenntnisse erfahrung erfahrungen idealerweise " +
    "student students science related field fields degree studium fach informatik m w d f mwd gmbh ag stelle team aufgaben profil bieten unser unsere unseren dich dir"
  ).split(" ")
);

function words(text) {
  return text
    .toLowerCase()
    .replace(/ß/g, "ss")
    .split(/[^a-zà-ÿ0-9+#]+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
}

function counts(list) {
  const m = new Map();
  for (const w of list) m.set(w, (m.get(w) ?? 0) + 1);
  return m;
}

export function keywordGaps(jobText, cvText, limit = 8) {
  const jobWords = words(jobText);
  const cvSet = new Set(words(cvText));
  const unigrams = counts(jobWords);
  const bigrams = counts(jobWords.slice(1).map((w, i) => `${jobWords[i]} ${w}`));
  const candidates = [];
  for (const [term, n] of bigrams) if (n >= 2) candidates.push({ term, n: n + 1 });
  for (const [term, n] of unigrams) if (n >= 2) candidates.push({ term, n });
  candidates.sort((a, b) => b.n - a.n || b.term.length - a.term.length);
  const picked = [];
  const skillTerms = [];
  for (const c of candidates) {
    if (findSkillsInLine(c.term).length > 0) {
      skillTerms.push(c.term);
      continue;
    }
    if (skillTerms.some((t) => t.split(" ").includes(c.term))) continue;
    if (picked.some((p) => p.term.includes(c.term) || c.term.includes(p.term))) continue;
    const inCv = c.term.split(" ").every((w) => cvSet.has(w));
    picked.push({ term: c.term, count: c.n, inCv });
    if (picked.length === limit) break;
  }
  return picked;
}
