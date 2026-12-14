import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPrintHtml, renderTicketSvg, TICKET_HEIGHT_MM, TICKET_WIDTH_MM } from "../src/lib/printTickets.ts";

test("ticket numbers are four vector glyphs without font text", () => {
  const svg = renderTicketSvg("2001", "/ticket-blank.png");
  const number = svg.match(/<g class="ticket-number"[^>]*>(.*?)<\/g>/s)?.[1] ?? "";
  assert.equal((number.match(/<path /g) ?? []).length, 4);
  assert.doesNotMatch(svg, /<text\b|font-family/);
  assert.match(svg, /aria-label="Vé số 2001"/);
  assert.throws(() => renderTicketSvg("12345", "/ticket-blank.png"));
});

test("A4 portrait places four proportional 150 mm tickets on each page", () => {
  const rows = Array.from({ length: 5 }, (_, index) => ({
    id: String(index + 1),
    ticket: String(index + 1).padStart(4, "0"),
    sourceRow: index + 2,
  }));
  const html = buildPrintHtml(rows, "/ticket-blank.png");
  assert.equal((html.match(/<section class="sheet">/g) ?? []).length, 2);
  assert.equal((html.match(/<div class="ticket">/g) ?? []).length, 5);
  assert.match(html, /@page \{ size: A4 portrait; margin: 0; \}/);
  assert.equal(TICKET_WIDTH_MM, 150);
  assert.ok(Math.abs(TICKET_HEIGHT_MM - 63.46) < 0.01);
  assert.ok(html.includes(`.ticket { width: ${TICKET_WIDTH_MM}mm; height: ${TICKET_HEIGHT_MM}mm;`));
  assert.match(html, /preserveAspectRatio="xMidYMid meet"/);
});
