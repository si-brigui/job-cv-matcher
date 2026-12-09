export function letterDate(lang, now = new Date()) {
  const locale = lang === "de" ? "de-DE" : "en-GB";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(now);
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

export function toDraft(letter, lang) {
  return {
    sender: { name: "", title: "", email: "", phone: "", city: "", linkedin: "", ...letter.sender },
    recipient: { contact: "", company: "", address: "", ...letter.recipient },
    date: letterDate(lang),
    subject: letter.subject ?? "",
    greeting: letter.greeting ?? "",
    body: (letter.paragraphs ?? []).join("\n\n"),
    closing: letter.closing ?? "",
  };
}

export function contactLines(sender) {
  return [sender.email, sender.phone, sender.city, sender.linkedin].filter(Boolean);
}

export function recipientLines(recipient) {
  return [recipient.contact, recipient.company, ...recipient.address.split(/\n|,\s*/)].map((l) => l.trim()).filter(Boolean);
}

export function composeText(d) {
  const blocks = [
    [d.sender.name, d.sender.title, ...contactLines(d.sender)].filter(Boolean).join("\n"),
    d.date,
    recipientLines(d.recipient).join("\n"),
    d.subject,
    d.greeting,
    d.body.trim(),
    [d.closing, d.sender.name].filter(Boolean).join("\n"),
  ];
  return blocks.filter(Boolean).join("\n\n");
}

export function letterFileName(d, ext) {
  const who = (d.sender.name || "cover-letter").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-");
  return `${who.replace(/^-|-$/g, "")}-cover-letter.${ext}`;
}

export function downloadTxt(d) {
  const blob = new Blob([composeText(d)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = letterFileName(d, "txt");
  a.click();
  URL.revokeObjectURL(url);
}

const INK = [46, 35, 33];
const SOFT = [110, 96, 92];
const BAND = [60, 46, 44];
const SUN = [233, 185, 73];

export async function downloadPdf(d) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 24;
  const right = 210 - 24;
  const width = right - left;
  const bottom = 297 - 22;

  doc.setFillColor(...BAND);
  doc.rect(0, 0, 210, 46, "F");
  doc.setFillColor(...SUN);
  doc.rect(0, 46, 210, 1.2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text(d.sender.name || "[Your name]", left, 22);
  if (d.sender.title) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11.5);
    doc.setTextColor(...SUN);
    doc.text(d.sender.title, left, 30);
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  contactLines(d.sender).forEach((line, i) => doc.text(line, right, 15 + i * 5.5, { align: "right" }));

  let y = 62;
  doc.setTextColor(...SOFT);
  doc.setFontSize(10);
  doc.text(d.date, right, y, { align: "right" });

  const rec = recipientLines(d.recipient);
  doc.setTextColor(...INK);
  rec.forEach((line, i) => {
    doc.setFont("helvetica", i === 0 ? "bold" : "normal");
    doc.setFontSize(10.5);
    doc.text(line, left, y + i * 5.2);
  });
  y += Math.max(rec.length, 1) * 5.2 + 12;

  const write = (text, { bold = false, size = 11, gap = 5.6, after = 4 } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...INK);
    for (const line of doc.splitTextToSize(text, width)) {
      if (y > bottom) {
        doc.addPage();
        y = 24;
      }
      doc.text(line, left, y);
      y += gap;
    }
    y += after;
  };

  if (d.subject) write(d.subject, { bold: true, size: 11.5, after: 6 });
  if (d.greeting) write(d.greeting);
  for (const p of d.body.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) write(p, { after: 3.5 });
  y += 4;
  if (d.closing) write(d.closing, { after: 1 });
  write(d.sender.name || "[Your name]", { after: 0 });

  doc.save(letterFileName(d, "pdf"));
}
