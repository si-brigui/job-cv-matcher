const TEXT = {
  en: {
    mustHard: (n) =>
      `${n} is required. If you have used it in a course, project or job, add it with one concrete example. If not, it is the first thing to learn for this role.`,
    mustSoft: (n) => `The ad asks for ${n.toLowerCase()}. Do not just list the word, show it with a fact from a project or job.`,
    related: (via, n) => `You list ${via}, which is close to ${n}. Make the link visible, for example "${via} (transferable to ${n})".`,
    task: (n) => `${n} is part of the daily work in this role, but your CV does not mention it.`,
    keyword: (term, count) =>
      `The ad uses "${term}" ${count} times, your CV never does. If it fits your experience, use the same words.`,
    years: (y) =>
      `The ad asks for ${y}+ years of experience. Count internships, working student jobs and larger projects, and put dates next to them.`,
    nice: (n) => `${n} is nice to have. A short course or a small project would close this gap.`,
  },
  de: {
    mustHard: (n) =>
      `${n} wird vorausgesetzt. Wenn du es in einem Kurs, Projekt oder Job genutzt hast, nenne es mit einem konkreten Beispiel. Wenn nicht, ist es das Erste, was du für diese Stelle lernen solltest.`,
    mustSoft: (n) =>
      `Die Anzeige verlangt ${n}. Nenne nicht nur das Wort, sondern zeige es mit einem Beispiel aus einem Projekt oder Job.`,
    related: (via, n) =>
      `Du nennst ${via}, das ist nah an ${n}. Mach die Verbindung sichtbar, zum Beispiel „${via} (übertragbar auf ${n})“.`,
    task: (n) => `${n} gehört zur täglichen Arbeit in dieser Stelle, kommt in deinem Lebenslauf aber nicht vor.`,
    keyword: (term, count) =>
      `Die Anzeige nutzt „${term}“ ${count}-mal, dein Lebenslauf nie. Wenn es zu deiner Erfahrung passt, verwende dieselben Worte.`,
    years: (y) =>
      `Die Anzeige verlangt ${y}+ Jahre Erfahrung. Zähle Praktika, Werkstudentenjobs und größere Projekte mit und schreibe die Zeiträume dazu.`,
    nice: (n) => `${n} ist ein Plus. Ein kurzer Kurs oder ein kleines Projekt würde diese Lücke schließen.`,
  },
};

export function suggestions(result, limit = 6, lang = "en") {
  const t = TEXT[lang] ?? TEXT.en;
  const out = [];
  const missing = result.items.filter((i) => i.status === "missing");
  const missingMust = missing.filter((i) => i.kind === "must");
  const related = result.items.filter((i) => i.status === "related");
  const missingTasks = missing.filter((i) => i.kind === "task" || i.kind === "other");
  const missingNice = missing.filter((i) => i.kind === "nice");

  for (const i of missingMust.filter((i) => !i.soft)) out.push({ priority: "high", text: t.mustHard(i.name) });
  for (const i of missingMust.filter((i) => i.soft)) out.push({ priority: "medium", text: t.mustSoft(i.name) });
  for (const i of related) out.push({ priority: "medium", text: t.related(i.via.name, i.name) });
  for (const i of missingTasks) out.push({ priority: "medium", text: t.task(i.name) });
  for (const k of result.keywords.filter((k) => !k.inCv).slice(0, 2)) {
    out.push({ priority: "low", text: t.keyword(k.term, k.count) });
  }
  if (result.years) out.push({ priority: "low", text: t.years(result.years.years) });
  for (const i of missingNice) out.push({ priority: "low", text: t.nice(i.name) });
  return out.slice(0, limit);
}
