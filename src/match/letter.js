export function letterFileName(ext) {
  const day = new Date().toISOString().slice(0, 10);
  return `cover-letter-${day}.${ext}`;
}

export function downloadTxt(text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = letterFileName("txt");
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadPdf(text) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margin = 25;
  const width = 210 - margin * 2;
  const lineHeight = 5.6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  let y = margin;
  for (const paragraph of text.split("\n")) {
    const lines = paragraph.trim() ? doc.splitTextToSize(paragraph, width) : [""];
    for (const line of lines) {
      if (y > 297 - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += lineHeight;
    }
  }
  doc.save(letterFileName("pdf"));
}
