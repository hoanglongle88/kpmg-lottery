export type TicketRow = { id: string; ticket: string; sourceRow: number };

function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeTicket(value: unknown) {
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 9999
  ) return String(value).padStart(4, "0");
  const raw = String(value ?? "").trim();
  if (/^\d{1,4}$/.test(raw)) return raw.padStart(4, "0");
  return raw;
}

export function parseTicketRows(rows: unknown[][]): {
  entrants: TicketRow[];
  errors: string[];
} {
  const errors: string[] = [];
  if (!rows.length) return { entrants: [], errors: ["File Excel chưa có dữ liệu."] };
  const headers = rows[0].map(normalizeHeader);
  const indexOf = (keys: string[]) => headers.findIndex((header) => keys.includes(header));
  const ticketIndex = indexOf(["sove", "masove", "ticket", "ticketnumber", "sothe"]);
  const orderIndex = indexOf(["stt", "no", "number", "order"]);
  if (orderIndex < 0 || ticketIndex < 0) return {
    entrants: [],
    errors: ["Không tìm thấy cột STT hoặc Số vé. Dùng các tiêu đề: STT, Số vé."],
  };

  const entrants: TicketRow[] = [];
  const ticketRows = new Map<string, number>();
  const orderRows = new Map<string, number>();
  rows.slice(1).forEach((row, offset) => {
    const sourceRow = offset + 2;
    const id = String(row[orderIndex] ?? "").trim();
    const ticket = normalizeTicket(row[ticketIndex]);
    if (!id && !ticket) return;
    if (!id) {
      errors.push(`Dòng ${sourceRow}: thiếu STT.`);
      return;
    }
    if (!/^\d{4}$/.test(ticket)) {
      errors.push(`Dòng ${sourceRow}: số vé “${ticket || "trống"}” phải gồm 4 chữ số.`);
      return;
    }
    if (ticketRows.has(ticket)) {
      errors.push(`Dòng ${sourceRow}: số vé ${ticket} bị trùng với dòng ${ticketRows.get(ticket)}.`);
      return;
    }
    if (orderRows.has(id)) {
      errors.push(`Dòng ${sourceRow}: STT ${id} bị trùng với dòng ${orderRows.get(id)}.`);
      return;
    }
    ticketRows.set(ticket, sourceRow);
    orderRows.set(id, sourceRow);
    entrants.push({ id, ticket, sourceRow });
  });
  if (!entrants.length && !errors.length) errors.push("Không tìm thấy số vé hợp lệ trong file.");
  return { entrants, errors };
}
