import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Download, FileSpreadsheet, Printer, Upload } from "lucide-react";
import { Button } from "./ui/button";
import { PRINT_TICKET_IMAGE, TICKETS_PER_A4_PAGE, buildPrintHtml, renderTicketSvg } from "../lib/printTickets";
import { parseTicketRows, type TicketRow } from "../lib/ticketData";

type PrintTicketsPanelProps = {
  rows: TicketRow[];
  setRows: Dispatch<SetStateAction<TicketRow[]>>;
  fileName: string;
  setFileName: Dispatch<SetStateAction<string>>;
  errors: string[];
  setErrors: Dispatch<SetStateAction<string[]>>;
};

export function PrintTicketsPanel({ rows, setRows, fileName, setFileName, errors, setErrors }: PrintTicketsPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const readFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setErrors([]);
    setRows([]);
    setFileName("");
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) throw new Error("File không có trang tính.");
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, {
        header: 1, raw: false, defval: "",
      });
      const parsed = parseTicketRows(rawRows);
      if (parsed.errors.length) {
        setErrors(parsed.errors);
      } else {
        setRows(parsed.entrants);
        setFileName(file.name);
      }
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Không thể đọc file này."]);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const downloadExample = async () => {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([["STT", "Số vé"], [1, "0001"], [2, "0002"]]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Danh sách vé in");
    XLSX.writeFile(book, "mau-danh-sach-in-ve.xlsx");
  };

  const openPrintLayout = () => {
    if (!rows.length || errors.length) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setErrors(["Trình duyệt đang chặn cửa sổ bản in. Hãy cho phép pop-up rồi thử lại."]);
      return;
    }
    const imageUrl = new URL(PRINT_TICKET_IMAGE, window.location.href).href;
    printWindow.document.open();
    printWindow.document.write(buildPrintHtml(rows, imageUrl));
    printWindow.document.close();
  };

  const preview = rows[0]?.ticket ?? "0001";
  return (
    <section className="panel-page print-panel" aria-label="In vé từ Excel">
      <div className="panel-section-title"><h3>Danh sách vé để in</h3><b>{rows.length}</b></div>
      <p className="print-intro">Nhập Excel có hai cột <strong>STT</strong> và <strong>Số vé</strong>. Mỗi số vé gồm 4 chữ số; số dạng 1 được hiểu là 0001.</p>
      <div className="panel-upload print-upload">
        <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" aria-label="Chọn Excel để in vé"
          onChange={(event) => void readFile(event.target.files?.[0])} />
        <FileSpreadsheet size={28} />
        <strong>{fileName || "Chọn file Excel để in"}</strong>
        <p>Dữ liệu chỉ được đọc trong trình duyệt, tách khỏi danh sách quay số.</p>
        <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={busy}>
          <Upload size={16} /> {busy ? "Đang đọc..." : "Chọn file"}
        </Button>
      </div>
      <button type="button" className="panel-link" onClick={() => void downloadExample()}>
        <Download size={15} /> Tải Excel mẫu
      </button>
      {errors.length > 0 && <div className="panel-error" role="alert"><strong>Kiểm tra lại file</strong>
        {errors.slice(0, 8).map((error) => <p key={error}>{error}</p>)}
        {errors.length > 8 && <p>...và {errors.length - 8} lỗi khác.</p>}
      </div>}
      <div className="print-preview-title"><strong>Xem trước vé</strong><span>15 × 5,5 cm · nền ngoài trong suốt</span></div>
      <div className="print-ticket-preview" dangerouslySetInnerHTML={{ __html: renderTicketSvg(preview, PRINT_TICKET_IMAGE) }} />
      {rows.length > 0 && <>
        <div className="print-list-heading"><strong>{rows.length} vé hợp lệ</strong><span>{Math.ceil(rows.length / TICKETS_PER_A4_PAGE)} trang A4 dọc, 4 vé/trang</span></div>
        <div className="print-list" role="table" aria-label="Danh sách vé sẽ in">
          <div className="print-list-head" role="row"><span role="columnheader">STT</span><span role="columnheader">Số vé</span><span role="columnheader">Dòng Excel</span></div>
          {rows.map((row) => <div className="print-list-row" role="row" key={`${row.id}-${row.ticket}`}>
            <span role="cell">{row.id}</span><strong role="cell">{row.ticket}</strong><span role="cell">{row.sourceRow}</span>
          </div>)}
        </div>
      </>}
      <Button variant="secondary" onClick={openPrintLayout} disabled={!rows.length || busy || errors.length > 0}>
        <Printer size={17} /> Mở bản in A4 dọc
      </Button>
      <p className="panel-page-note">Bản in dùng artwork khoảng 300 dpi tại kích thước thật; số vé là nét vector nên không phụ thuộc font trên máy in. Trong hộp thoại in chọn tỷ lệ 100%; có thể in trực tiếp hoặc lưu PDF.</p>
    </section>
  );
}
