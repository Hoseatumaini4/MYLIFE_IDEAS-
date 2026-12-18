"use client";

// Turns the AI's light markdown into [type, text] blocks, shared by the screen and the PDF.
const blocks = (t) => String(t || "").split("\n").map((l) => l.trim()).filter((l) => l && !/^[-*_|:\s]+$/.test(l)).map((l) => {
  const c = l.replace(/\*\*|__|`/g, "");
  if (/^#{1,6}\s/.test(c)) return ["h", c.replace(/^#+\s*/, "")];
  if (/^([-*•])\s+/.test(c)) return ["li", c.replace(/^([-*•])\s+/, "")];
  return ["p", c];
});

import { t } from "../lib/i18n";

export async function exportPdf(title, text) {
  const { jsPDF } = await import("jspdf");
  const d = new jsPDF({ unit: "mm", format: "a4" }), W = 170;
  let y = 22;
  const put = (s, size, style, x = 20, gap = 2) => {
    d.setFont("times", style); d.setFontSize(size);
    // The built-in PDF fonts cover Latin text only (English and Kiswahili).
    const clean = s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/•/g, "-").replace(/[^\x20-\xFF]/g, "");
    for (const line of d.splitTextToSize(clean, W - (x - 20))) {
      if (y > 275) { d.addPage(); y = 22; }
      d.text(line, x, y); y += size * 0.5;
    }
    y += gap;
  };
  put("MyLifeSeen", 11, "italic");
  put(title, 18, "bold");
  put("Prepared " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), 10, "normal", 20, 3);
  d.line(20, y - 3, 190, y - 3); y += 4;
  blocks(text).forEach(([k, s]) => k === "h" ? (y += 2, put(s, 13, "bold")) : k === "li" ? put("- " + s, 11, "normal", 25, 1) : put(s, 11, "normal"));
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) { d.setPage(i); d.setFontSize(9); d.text(`Page ${i} of ${n}`, 190, 288, { align: "right" }); }
  d.save(`mylifeseen-${title.replace(/[^\w]+/g, "-").toLowerCase()}.pdf`);
}

export default function Report({ title, text }) {
  return (
    <div className="report-body">
      {blocks(text).map(([k, s], i) => k === "h" ? <h4 key={i}>{s}</h4> : <p key={i} className={k === "li" ? "li" : undefined}>{s}</p>)}
      <button onClick={() => exportPdf(title, text).catch(() => alert(t("Could not create the PDF. Please try again.")))}>{t("Download PDF")}</button>
    </div>
  );
}
