export const LANGS = ["en", "de"];

export const STRINGS = {
  en: {
    title: "Job ↔ CV Matcher",
    intro:
      "Paste a job ad and your CV. The matcher finds the skills the ad asks for, checks which ones your CV shows, and explains every result with the line it came from. Everything runs in your browser.",
    source: "Source on GitHub",
    language: "Language",
    jobAd: "Job ad",
    jobSource: "Job ad source",
    ownAd: "My own ad",
    tryExample: "Try an example",
    jobPlaceholder: "Paste the full job ad here, including the tasks and the requirements.",
    cv: "CV",
    edited: "edited",
    uploadPdf: "Upload PDF",
    reading: "Reading…",
    sampleCv: "Sample CV",
    sampleCvName: "Sample CV (fictional)",
    cvPlaceholder: "Paste your CV as text or upload a PDF.",
    empty: "Paste a job ad above to see how well your CV fits it.",
    matchUnit: "% match",
    scoreLabel: (s) => `Match score ${s} percent`,
    verdict: { good: "Strong match", ok: "Good match with gaps", warn: "Partial match", bad: "Weak match" },
    mustCovered: (a, b) => `${a} of ${b} must-haves covered.`,
    years: (y) => ` The ad asks for ${y}+ years of experience.`,
    weights: "Must-haves count three times, daily tasks twice, nice-to-haves once. Related skills give half credit.",
    inCv: "in your CV",
    related: "related",
    missing: "missing",
    requirements: "Requirements",
    kind: { must: "Must have", task: "Daily work", other: "Mentioned", nice: "Nice to have" },
    status: { match: "In your CV", related: "Related", missing: "Missing" },
    relatedTo: (n) => `Related: ${n}`,
    ad: "Ad",
    improve: "What to improve",
    nothingMissing: "Nothing important is missing.",
    repeats: "Words the ad repeats",
    repeatsNote: "Green words already appear in your CV.",
    otherSkills: "Your other skills",
    otherNote: "Not asked for in this ad, but worth keeping if there is space.",
    llmTitle: "Rewrite with an LLM",
    llmIntro:
      "Sends the ad and the CV to the model and asks for three bullet points tailored to this ad. Each one shows the line of your CV it comes from.",
    suggest: "Suggest bullet points",
    writing: "Writing…",
    checking: "Checking…",
    llmOff: "Not configured on this deployment. The matching above does not need it.",
    fromCv: "From your CV",
    gap: "Biggest gap",
    copy: "Copy",
    copied: "Copied",
    writtenBy: (m) => `Written by ${m}. Check every line before you use it.`,
    letterTitle: "Cover letter",
    letterIntro:
      "Writes a short cover letter for this ad from the facts in your CV. Details the model cannot know stay in [brackets] for you to fill in.",
    letterButton: "Write a cover letter",
    letterLocked: (s) =>
      `Your CV covers ${s}% of this ad. A cover letter only makes sense from 50%, so close the gaps above first.`,
    downloadTxt: "Download TXT",
    downloadPdf: "Download PDF",
    placeholdersLeft: (n) => `${n} placeholder${n === 1 ? "" : "s"} left to fill in.`,
    footer:
      "Sample job ads and the sample CV are fictional. Your CV is only sent anywhere if you press one of the LLM buttons.",
  },
  de: {
    title: "Job ↔ CV Matcher",
    intro:
      "Füge eine Stellenanzeige und deinen Lebenslauf ein. Der Matcher findet die geforderten Skills, prüft, welche dein Lebenslauf zeigt, und belegt jedes Ergebnis mit der Zeile, aus der es stammt. Alles läuft in deinem Browser.",
    source: "Code auf GitHub",
    language: "Sprache",
    jobAd: "Stellenanzeige",
    jobSource: "Quelle der Stellenanzeige",
    ownAd: "Eigene Anzeige",
    tryExample: "Beispiel testen",
    jobPlaceholder: "Füge hier die komplette Stellenanzeige ein, mit Aufgaben und Anforderungen.",
    cv: "Lebenslauf",
    edited: "bearbeitet",
    uploadPdf: "PDF hochladen",
    reading: "Wird gelesen…",
    sampleCv: "Beispiel-CV",
    sampleCvName: "Beispiel-Lebenslauf (fiktiv)",
    cvPlaceholder: "Füge deinen Lebenslauf als Text ein oder lade ein PDF hoch.",
    empty: "Füge oben eine Stellenanzeige ein, um zu sehen, wie gut dein Lebenslauf passt.",
    matchUnit: "% Match",
    scoreLabel: (s) => `Übereinstimmung ${s} Prozent`,
    verdict: { good: "Starker Match", ok: "Guter Match mit Lücken", warn: "Teilweiser Match", bad: "Schwacher Match" },
    mustCovered: (a, b) => `${a} von ${b} Muss-Anforderungen erfüllt.`,
    years: (y) => ` Die Anzeige verlangt ${y}+ Jahre Erfahrung.`,
    weights:
      "Muss-Anforderungen zählen dreifach, tägliche Aufgaben doppelt, Pluspunkte einfach. Verwandte Skills zählen zur Hälfte.",
    inCv: "im Lebenslauf",
    related: "verwandt",
    missing: "fehlen",
    requirements: "Anforderungen",
    kind: { must: "Muss", task: "Tägliche Arbeit", other: "Erwähnt", nice: "Von Vorteil" },
    status: { match: "Im Lebenslauf", related: "Verwandt", missing: "Fehlt" },
    relatedTo: (n) => `Verwandt: ${n}`,
    ad: "Anz.",
    improve: "Was du verbessern kannst",
    nothingMissing: "Es fehlt nichts Wichtiges.",
    repeats: "Wörter, die die Anzeige wiederholt",
    repeatsNote: "Grüne Wörter stehen schon in deinem Lebenslauf.",
    otherSkills: "Deine weiteren Skills",
    otherNote: "In dieser Anzeige nicht gefragt, aber behalten, wenn Platz ist.",
    llmTitle: "Mit einem LLM umschreiben",
    llmIntro:
      "Schickt Anzeige und Lebenslauf an das Modell und bittet um drei Stichpunkte für genau diese Stelle. Zu jedem siehst du die Zeile aus deinem Lebenslauf, aus der er stammt.",
    suggest: "Stichpunkte vorschlagen",
    writing: "Wird geschrieben…",
    checking: "Wird geprüft…",
    llmOff: "Auf dieser Seite nicht eingerichtet. Der Abgleich oben braucht es nicht.",
    fromCv: "Aus deinem Lebenslauf",
    gap: "Größte Lücke",
    copy: "Kopieren",
    copied: "Kopiert",
    writtenBy: (m) => `Geschrieben von ${m}. Prüfe jede Zeile, bevor du sie nutzt.`,
    letterTitle: "Anschreiben",
    letterIntro:
      "Schreibt ein kurzes Anschreiben für diese Anzeige aus den Fakten in deinem Lebenslauf. Was das Modell nicht wissen kann, bleibt in [Klammern] zum Ausfüllen.",
    letterButton: "Anschreiben erstellen",
    letterLocked: (s) =>
      `Dein Lebenslauf deckt ${s} % dieser Anzeige ab. Ein Anschreiben lohnt sich erst ab 50 %, schließe also zuerst die Lücken oben.`,
    downloadTxt: "TXT herunterladen",
    downloadPdf: "PDF herunterladen",
    placeholdersLeft: (n) => `Noch ${n} ${n === 1 ? "Platzhalter" : "Platzhalter"} auszufüllen.`,
    footer:
      "Die Beispielanzeigen und der Beispiel-Lebenslauf sind fiktiv. Dein Lebenslauf wird nur verschickt, wenn du einen der LLM-Buttons drückst.",
  },
};

export function initialLang() {
  try {
    const saved = localStorage.getItem("lang");
    if (LANGS.includes(saved)) return saved;
  } catch {
    return "en";
  }
  return typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("de") ? "de" : "en";
}

export function saveLang(lang) {
  try {
    localStorage.setItem("lang", lang);
  } catch {
    return;
  }
}
