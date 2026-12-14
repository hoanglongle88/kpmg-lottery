import type { TicketRow } from "./ticketData";

export const PRINT_TICKET_IMAGE = "/ticket-blank.png";
export const TICKETS_PER_A4_PAGE = 4;

// Numerals are SVG paths so the print driver never substitutes a missing font.
const DIGIT_PATHS = [
  "M50 9 C24 9 13 32 13 77 C13 122 24 145 50 145 C76 145 87 122 87 77 C87 32 76 9 50 9 Z",
  "M19 37 L57 10 L57 144 M17 144 H96",
  "M16 43 C18 20 35 9 58 9 C82 9 93 24 87 47 C82 69 48 94 14 144 H95",
  "M18 27 C36 5 79 4 87 32 C93 55 75 74 51 76 C77 76 94 94 88 119 C81 148 40 156 16 130",
  "M76 144 V10 L12 96 H98",
  "M89 10 H25 L19 72 C39 61 82 65 89 103 C96 141 54 158 17 135",
  "M85 13 C43 -1 17 42 17 95 C17 143 63 157 83 130 C103 102 80 70 20 89",
  "M12 10 H94 L42 145",
  "M51 76 C20 71 14 50 20 31 C27 3 75 1 83 30 C90 55 72 74 51 76 Z M51 76 C15 79 12 108 20 129 C30 157 78 157 88 128 C96 103 80 80 51 76 Z",
  "M81 67 C29 83 9 53 18 28 C28 1 72 1 84 27 C98 55 87 129 52 145 C35 153 18 146 12 140",
];

function renderNumberPaths(number: string): string {
  return `<g fill="none" stroke="#102449" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" transform="translate(620 544)">${[...number].map((digit, index) => `<path transform="translate(${index * 112} 0)" d="${DIGIT_PATHS[Number(digit)]}" />`).join("")}</g>`;
}

export function renderTicketSvg(number: string, imageUrl: string): string {
  if (!/^\d{4}$/.test(number)) throw new Error("Số vé in phải gồm 4 chữ số.");
  return `<svg class="ticket-art" xmlns="http://www.w3.org/2000/svg" viewBox="85 43 1755 742.5" preserveAspectRatio="none" role="img" aria-label="Vé số ${number}">
    <image href="${imageUrl}" x="0" y="0" width="1927" height="816" />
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
