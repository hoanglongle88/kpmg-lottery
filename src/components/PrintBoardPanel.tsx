import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "./ui/button";
import { BOARD_DPI, BOARD_IMAGE, createBoardPdf } from "../lib/printBoard";

export function PrintBoardPanel() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const downloadPdf = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(BOARD_IMAGE);
      if (!response.ok) throw new Error("Không tải được ảnh phôi bảng.");
      const pdf = createBoardPdf(new Uint8Array(await response.arrayBuffer()));
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = "kpmg-danang-phoi-bang-1200x2000mm.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tạo PDF phôi bảng.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel-page print-panel" aria-label="In phôi bảng">
      <div className="panel-section-title"><h3>Phôi bảng KPMG Đà Nẵng</h3></div>
      <p className="print-intro">Xuất nguyên thiết kế phôi bảng thành PDF một trang, đúng khổ <strong>ngang 1,2 m × cao 2 m</strong>. Ảnh được nhúng nguyên bản, không co giãn hay nén lại.</p>
      <div className="board-print-preview"><img src={BOARD_IMAGE} alt="Phôi bảng KPMG Đà Nẵng" /></div>
      <div className="board-print-facts"><span>Khổ thành phẩm <strong>1200 × 2000 mm</strong></span><span>Ảnh gốc <strong>1536 × 2560 px</strong></span></div>
      <Button variant="secondary" onClick={() => void downloadPdf()} disabled={busy}>
        <Download size={17} /> {busy ? "Đang tạo PDF..." : "Tải PDF phôi bảng đúng khổ"}
      </Button>
      {error && <div className="panel-error" role="alert">{error}</div>}
      <p className="panel-page-note">Lưu ý cho xưởng in: ảnh gốc chỉ đạt khoảng {BOARD_DPI.toFixed(1)} dpi khi in ở 1,2 × 2 m. PDF giữ đúng kích thước và chất lượng nguồn, nhưng không tạo thêm chi tiết. File hiện là RGB và chưa có bleed. Nên duyệt một bản in thử hoặc dùng file thiết kế gốc độ phân giải cao nếu cần nhìn sắc nét ở cự ly gần.</p>
    </section>
  );
}
