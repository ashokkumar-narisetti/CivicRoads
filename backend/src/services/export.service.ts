import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import type { Request, Response } from 'express';
import { local, snapshot } from './portal.service';

export async function generate(req: Request, res: Response) {
  const { type, format } = z
    .object({
      type: z.enum([
        'Complaint summary',
        'Severity summary',
        'Repair expenditure',
        'Work orders',
        'Resolution performance',
      ]),
      format: z.enum(['pdf', 'xlsx']),
    })
    .parse(req.body);
  const { summary: s, rows, period } = await snapshot(req, req.body);
  const staff = req.staff!;
  const inr = (n: number | null) =>
    n == null ? 'Unavailable' : 'INR ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const title = 'CivicRoads | ' + type;
  const subtitle = [
    staff.name + ' / ' + ('municipality' in staff ? staff.municipality.name : ''),
    period,
    'Generated ' + local(new Date()).toFormat('dd LLL yyyy HH:mm ZZZZ'),
  ];
  const summary = [
    'Total ' +
      s.total +
      '   Pending ' +
      s.pending +
      '   Completed ' +
      s.completed +
      '   Rejected ' +
      s.rejected +
      '   Resolution ' +
      s.resolution +
      '%',
    'Orders ' + s.orders + '   Overdue ' + s.overdue + '   Average resolution hours ' + (s.hours ?? 'N/A'),
    'Preliminary ' +
      inr(s.low) +
      ' - ' +
      inr(s.high) +
      '   Verified ' +
      inr(s.verified) +
      '   Actual ' +
      inr(s.actual),
    'Excluded demo estimates ' +
      s.demoCount +
      '   Severity ' +
      s.severities.map((x) => x.name + ' ' + x.value).join(', '),
  ];
  const date = (v?: Date) => (v ? local(v).toFormat('yyyy-MM-dd') : '-');
  const columns = {
    'Complaint summary': ['Location', 'Ward', 'Potholes', 'Severity', 'Verification'],
    'Severity summary': ['Potholes', 'Preliminary', 'Verified', 'Verification'],
    'Repair expenditure': ['Preliminary INR', 'Verified INR', 'Actual INR', 'Pricing'],
    'Work orders': ['Order', 'Priority', 'Assigned to', 'Deadline', 'Completed'],
    'Resolution performance': ['Order', 'Expected', 'Completed', 'Hours', 'Overdue'],
  }[type];
  const headers = ['Tracking ID', 'Submitted', 'Status', ...columns];
  const records = rows
    .filter((r) => type !== 'Work orders' || r.order)
    .map((r) =>
      [
        r.code,
        date(r.createdAt),
        r.status,
        ...{
          'Complaint summary': [r.location, r.ward, r.count, r.severity, r.verification],
          'Severity summary': [r.count, r.severity, r.verifiedSeverity, r.verification],
          'Repair expenditure': [
            r.low == null ? '-' : (r.demo ? 'DEMO ' : '') + inr(r.low) + ' - ' + inr(r.high),
            r.verified,
            r.actual,
            r.demo ? 'Demo excluded' : 'Preliminary only',
          ],
          'Work orders': [r.order, r.priority, r.assignee, date(r.expectedAt), date(r.completedAt)],
          'Resolution performance': [
            r.order,
            date(r.expectedAt),
            date(r.completedAt),
            r.completedAt ? +((+r.completedAt - +r.createdAt) / 3600000).toFixed(2) : null,
            r.overdue ? 'Yes' : 'No',
          ],
        }[type],
      ].map((v) => v ?? '-'),
    );
  return render(res, type, format, title, subtitle, summary, headers, records);
}
export async function render(
  res: Response,
  type: string,
  format: string,
  title: string,
  subtitle: string[],
  summary: string[],
  headers: string[],
  records: (string | number)[][],
) {
  const inr = (n: number) => 'INR ' + n.toFixed(2);
  res.attachment('CivicRoads-' + type.replaceAll(' ', '-') + '.' + format);
  if (format === 'csv') {
    const quote = (v: string | number) =>
      '"' +
      (typeof v === 'string' && /^\s*[=+@-]/.test(v) ? "'" : '') +
      String(v).replaceAll('"', '""') +
      '"';
    return res
      .type('text/csv')
      .send(
        '\uFEFF' +
          [[title], ...subtitle.map((x) => [x]), ...summary.map((x) => [x]), headers, ...records]
            .map((row) => row.map(quote).join(','))
            .join('\r\n'),
      );
  }
  if (format === 'xlsx') {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('CivicRoads', {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.headerFooter.oddFooter = '&CPage &P of &N';
    sheet.columns = headers.map(() => ({ width: 30 }));
    for (const label of [title, ...subtitle, ...summary]) {
      const row = sheet.addRow([label]);
      sheet.mergeCells(row.number, 1, row.number, headers.length);
      row.font = { bold: row.number === 1, color: { argb: 'FF14253B' }, size: row.number === 1 ? 16 : 11 };
    }
    const heading = sheet.addRow(headers);
    heading.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    heading.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14253B' } };
    for (const record of records) {
      const row = sheet.addRow(
        record.map((v) => (typeof v === 'string' && /^[\s]*[=+@-]/.test(v) ? "'" + v : v)),
      );
      row.alignment = { wrapText: true, vertical: 'middle' };
      headers.forEach((h, i) => {
        if (h.includes('INR')) row.getCell(i + 1).numFmt = '"INR "##,##,##0.00';
      });
    }
    return res.send(Buffer.from(await book.xlsx.writeBuffer()));
  }
  const doc = new PDFDocument({ layout: 'landscape', size: 'A4', margin: 30 });
  doc.on('error', () => res.destroy());
  doc.pipe(res);
  const width = doc.page.width - 60,
    cell = width / headers.length;
  let y = 0,
    page = 0;
  function header() {
    if (page) doc.addPage();
    doc.fillColor('#14253b').fontSize(18).text(title, 30, 26);
    doc.fontSize(10).text('Page ' + ++page, 735, 32);
    y = 58;
    for (const label of [...subtitle, ...summary]) {
      doc.text(label, 30, y, { width });
      y = doc.y + 4;
    }
    doc.rect(30, y, width, 22).fill('#14253b');
    headers.forEach((h, i) =>
      doc
        .fillColor('white')
        .fontSize(9)
        .text(h, 34 + i * cell, y + 6, { width: cell - 7 }),
    );
    y += 24;
  }
  header();
  for (const record of records) {
    const values = record.map((v, i) =>
      typeof v === 'number' && headers[i].includes('INR') ? inr(v) : String(v),
    );
    doc.fontSize(9);
    const height = Math.max(21, ...values.map((v) => doc.heightOfString(v, { width: cell - 8 }) + 10));
    if (y + height > 550) {
      header();
      doc.fontSize(9);
    }
    values.forEach((v, i) => doc.fillColor('#14253b').text(v, 34 + i * cell, y + 4, { width: cell - 8 }));
    y += height;
    doc
      .moveTo(30, y)
      .lineTo(30 + width, y)
      .strokeColor('#dde4eb')
      .stroke();
  }
  doc.end();
}
