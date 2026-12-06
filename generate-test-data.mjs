import * as XLSX from 'xlsx';
import { randomInt } from 'node:crypto';
import * as fs from 'node:fs';

XLSX.set_fs(fs);

const familyNames = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý'];
const middleNames = ['Minh', 'Thị', 'Quang', 'Gia', 'Thanh', 'Ngọc', 'Đức', 'Hải', 'Tường', 'Bảo', 'Phương', 'Khánh', 'Anh', 'Thu', 'Tuấn', 'Hồng'];
const givenNames = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hân', 'Huy', 'Khang', 'Lan', 'Linh', 'Long', 'Mai', 'Nam', 'Ngân', 'Nhật', 'Phúc', 'Quân', 'Quỳnh', 'Sơn', 'Thảo', 'Thiện', 'Trang', 'Trúc', 'Tú', 'Vy', 'Yến', 'Đạt', 'Hiếu', 'My'];

const usedNames = new Set();
const usedTickets = new Set();
const rows = [['STT', 'Tên', 'Số vé']];
for (let i = 1; i <= 50; i += 1) {
  let name;
  do {
    name = `${familyNames[randomInt(familyNames.length)]} ${middleNames[randomInt(middleNames.length)]} ${givenNames[randomInt(givenNames.length)]}`;
  } while (usedNames.has(name));
  usedNames.add(name);

  let ticket;
  do {
    ticket = String(randomInt(10000)).padStart(4, '0');
  } while (usedTickets.has(ticket));
  usedTickets.add(ticket);
  rows.push([i, name, ticket]);
}

const sheet = XLSX.utils.aoa_to_sheet(rows);
sheet['!cols'] = [{ wch: 8 }, { wch: 30 }, { wch: 14 }];
sheet['!autofilter'] = { ref: 'A1:C51' };
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, sheet, 'Danh sách vé');
const outputDir = 'outputs/kpmg-lottery-test';
fs.mkdirSync(outputDir, { recursive: true });
XLSX.writeFile(workbook, `${outputDir}/danh-sach-quay-so-50-nguoi.xlsx`);
