import type { TicketRow } from "./ticketData";
import { numberGlyphs, titleGlyphs } from "./ticketGlyphs.ts";

export const PRINT_TICKET_IMAGE = "/ticket-blank.png";
export const TICKETS_PER_A4_PAGE = 4;

function outlinedText(
  value: string,
  glyphs: Record<string, { path: string; advance: number }>,
  x: number,
  baseline: number,
  scaleX: number,
  scaleY: number,
  className: string,
): string {
  const width = [...value].reduce((sum, character) => sum + (character === " " ? 340 : glyphs[character].advance), 0);
  let offset = 0;
  const paths = [...value].map((character) => {
    if (character === " ") {
      offset += 340;
      return "";
    }
    const glyph = glyphs[character];
    const path = `<path transform="translate(${offset} 0)" d="${glyph.path}" />`;
    offset += glyph.advance;
    return path;
  }).join("");
  return `<g class="${className}" fill="#102449" transform="translate(${(x - width * scaleX / 2).toFixed(2)} ${baseline}) scale(${scaleX} ${-scaleY})">${paths}</g>`;
}

function renderNumberPaths(number: string): string {
  const glyphs = Object.fromEntries(numberGlyphs.map((glyph, index) => [String(index), glyph]));
  return outlinedText(number, glyphs, 845, 694, 0.165, 0.175, "ticket-number");
}

function renderEventTitle(): string {
  return outlinedText("YEAR END PARTY 2026", titleGlyphs, 838, 421, 0.036, 0.047, "ticket-event-title");
}

export function renderTicketSvg(number: string, imageUrl: string): string {
  if (!/^\d{4}$/.test(number)) throw new Error("Số vé in phải gồm 4 chữ số.");
  return `<svg class="ticket-art" xmlns="http://www.w3.org/2000/svg" viewBox="85 43 1755 742.5" preserveAspectRatio="none" role="img" aria-label="Vé số ${number}">
    <defs>
      <clipPath id="year-cover-${number}"><rect x="585" y="373" width="485" height="62" /></clipPath>
    </defs>
    <image href="${imageUrl}" x="0" y="0" width="1927" height="816" />
    <image href="${imageUrl}" x="-715" y="22" width="1927" height="816" clip-path="url(#year-cover-${number})" />
    ${renderEventTitle()}
    ${renderNumberPaths(number)}
  </svg>`;
}

export function buildPrintHtml(rows: TicketRow[], imageUrl: string): string {
  if (!rows.length) throw new Error("Chưa có vé để in.");
  const pages: string[] = [];
  for (let start = 0; start < rows.length; start += TICKETS_PER_A4_PAGE) {
    const cards = rows.slice(start, start + TICKETS_PER_A4_PAGE)
      .map((row) => `<div class="ticket">${renderTicketSvg(row.ticket, imageUrl)}</div>`)
      .join("");
    pages.push(`<section class="sheet">${cards}</section>`);
  }
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8" />
    <title>Vé KPMG — ${rows.length} vé</title>
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; background: #e8eaf0; font-family: Arial, sans-serif; }
      .toolbar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 18px; padding: 12px 18px; background: #10266d; color: white; }
      .toolbar strong { font-size: 15px; }
      .toolbar span { font-size: 13px; }
      .toolbar button { border: 0; border-radius: 5px; padding: 9px 16px; background: #f5c66d; color: #10266d; font-weight: 700; cursor: pointer; }
      .toolbar button:disabled { opacity: .55; cursor: wait; }
      .sheet { width: 210mm; height: 297mm; padding: 26.5mm 30mm; margin: 20px auto; background: white; display: grid; grid-template-columns: 150mm; grid-template-rows: repeat(4, 55mm); row-gap: 8mm; box-shadow: 0 12px 28px #0817412a; }
      .ticket { width: 150mm; height: 55mm; overflow: hidden; break-inside: avoid; }
      .ticket-art { display: block; width: 150mm; height: 55mm; }
      @page { size: A4 portrait; margin: 0; }
      @media print {
        html, body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .toolbar { display: none; }
        .sheet { margin: 0; box-shadow: none; break-after: page; page-break-after: always; }
        .sheet:last-child { break-after: auto; page-break-after: auto; }
      }
    </style></head><body>
    <div class="toolbar"><strong>${rows.length} vé · ${pages.length} trang A4 dọc</strong><button id="print-button" type="button" onclick="window.print()" disabled>In / Lưu PDF</button><span>Chọn tỷ lệ 100%, tắt đầu trang/chân trang khi in.</span></div>
    ${pages.join("")}<script>window.addEventListener("load", () => { document.getElementById("print-button").disabled = false; });</script></body></html>`;
}
