import type { TicketRow } from "./ticketData";

export const PRINT_TICKET_IMAGE = "/ticket-blank.png";
export const TICKETS_PER_A4_PAGE = 6;

export function renderTicketSvg(number: string, imageUrl: string): string {
  if (!/^\d{4}$/.test(number)) throw new Error("Số vé in phải gồm 4 chữ số.");
  return `<svg class="ticket-art" xmlns="http://www.w3.org/2000/svg" viewBox="85 43 1755 742.5" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Vé số ${number}">
    <image href="${imageUrl}" x="0" y="0" width="1927" height="816" />
    <text x="845" y="696" text-anchor="middle" fill="#102449" font-family="Georgia, 'Times New Roman', serif" font-size="195" font-weight="700" letter-spacing="-6">${number}</text>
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
      .sheet { width: 297mm; height: 210mm; padding: 15.5mm 15mm; margin: 20px auto; background: white; display: grid; grid-template-columns: repeat(2, 130mm); grid-template-rows: repeat(3, 55mm); column-gap: 7mm; row-gap: 7mm; box-shadow: 0 12px 28px #0817412a; }
      .ticket { width: 130mm; height: 55mm; overflow: hidden; break-inside: avoid; }
      .ticket-art { display: block; width: 130mm; height: 55mm; }
      @page { size: A4 landscape; margin: 0; }
      @media print {
        html, body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .toolbar { display: none; }
        .sheet { margin: 0; box-shadow: none; break-after: page; page-break-after: always; }
        .sheet:last-child { break-after: auto; page-break-after: auto; }
      }
    </style></head><body>
    <div class="toolbar"><strong>${rows.length} vé · ${pages.length} trang A4 ngang</strong><button id="print-button" type="button" onclick="window.print()" disabled>In / Lưu PDF</button><span>Chọn tỷ lệ 100%, tắt đầu trang/chân trang khi in.</span></div>
    ${pages.join("")}<script>window.addEventListener("load", () => { document.getElementById("print-button").disabled = false; });</script></body></html>`;
}
