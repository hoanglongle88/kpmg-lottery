export const BOARD_IMAGE = "/board-blank.jpg";
export const BOARD_WIDTH_MM = 1200;
export const BOARD_HEIGHT_MM = 2000;
export const BOARD_SOURCE_WIDTH = 1536;
export const BOARD_SOURCE_HEIGHT = 2560;
export const BOARD_DPI = BOARD_SOURCE_WIDTH / (BOARD_WIDTH_MM / 25.4);

function joinBytes(parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

/** Wrap the original JPEG bytes in a PDF page at the board's physical size. */
export function createBoardPdf(jpeg: Uint8Array): Blob {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[jpeg.length - 2] !== 0xff || jpeg[jpeg.length - 1] !== 0xd9) {
    throw new Error("Phôi bảng không phải file JPEG hợp lệ.");
  }

  const encoder = new TextEncoder();
  const ascii = (value: string) => encoder.encode(value);
  const widthPt = (BOARD_WIDTH_MM * 72 / 25.4).toFixed(6);
  const heightPt = (BOARD_HEIGHT_MM * 72 / 25.4).toFixed(6);
  const content = ascii(`q\n${widthPt} 0 0 ${heightPt} 0 0 cm\n/Im0 Do\nQ\n`);
  const objects: Uint8Array[] = [
    ascii("<< /Type /Catalog /Pages 2 0 R >>"),
    ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),
    joinBytes([ascii(`<< /Type /XObject /Subtype /Image /Width ${BOARD_SOURCE_WIDTH} /Height ${BOARD_SOURCE_HEIGHT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, ascii("\nendstream")]),
    joinBytes([ascii(`<< /Length ${content.length} >>\nstream\n`), content, ascii("endstream")]),
  ];
  const chunks: Uint8Array[] = [ascii("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  const offsets = [0];
  let byteLength = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(byteLength);
    const chunk = joinBytes([ascii(`${index + 1} 0 obj\n`), object, ascii("\nendobj\n")]);
    chunks.push(chunk);
    byteLength += chunk.length;
  });
  const xrefOffset = byteLength;
  chunks.push(ascii(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));
  const pdf = joinBytes(chunks);
  return new Blob([pdf as BlobPart], { type: "application/pdf" });
}
