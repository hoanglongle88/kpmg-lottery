import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPrintHtml, renderTicketSvg, TICKET_HEIGHT_MM, TICKET_WIDTH_MM } from "../src/lib/printTickets.ts";
import { numberGlyphs } from "../src/lib/ticketGlyphs.ts";

test("ticket numbers are four vector glyphs without font text", () => {
  const svg = renderTicketSvg("2001", "/ticket-blank.png");
  const number = svg.match(/<g class="ticket-number"[^>]*>(.*?)<\/g>/s)?.[1] ?? "";
  assert.equal((number.match(/<path /g) ?? []).length, 4);
  assert.doesNotMatch(svg, /<text\b|font-family/);
  assert.match(svg, /aria-label="Vé số 2001"/);
  assert.throws(() => renderTicketSvg("12345", "/ticket-blank.png"));
});

test("all 10,000 ticket numbers center their visible outlines between the decorations", () => {
  for (let index = 0; index < 10000; index += 1) {
    const number = String(index).padStart(4, "0");
    const svg = renderTicketSvg(number, "/ticket-blank.png");
    const translation = Number(svg.match(/class="ticket-number"[^>]*transform="translate\(([-\d.]+)/)?.[1]);
    assert.ok(Number.isFinite(translation), `Missing position for ${number}`);

    let advance = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    for (const digit of number) {
      const glyph = numberGlyphs[Number(digit)];
      minX = Math.min(minX, advance + glyph.minX);
      maxX = Math.max(maxX, advance + glyph.maxX);
      advance += glyph.advance;
    }
    const left = translation + minX * 0.165;
    const right = translation + maxX * 0.165;
    assert.ok(Math.abs((left + right) / 2 - 845) < 0.01, `Off-center number ${number}`);
    assert.ok(left > 590 && right < 1090, `Number ${number} overlaps the decorations`);
  }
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
