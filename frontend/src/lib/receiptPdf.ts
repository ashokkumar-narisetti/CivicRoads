import { jsPDF } from 'jspdf';
import type { Receipt } from '../pages/citizen/ReportReceipt';

export async function downloadReceipt(r: Receipt) {
  const photo = new Image();
  photo.src = r.photoUrl;
  await photo.decode();

  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const width = pdf.internal.pageSize.getWidth();
  const margin = 40,
    body = width - margin * 2;
  const navy = '#1B2430',
    gold = '#FFC93C',
    slate = '#5B6472';
  pdf.setProperties({ title: 'CivicRoads report ' + r.complaintCode, author: 'CivicRoads' });
  let y = 0;
  function pageHeader() {
    pdf.setFillColor(navy).rect(0, 0, width, 74, 'F');
    pdf.setFillColor(gold).rect(margin, 34, 20, 5, 'F');
    pdf
      .setFont('helvetica', 'bold')
      .setFontSize(20)
      .setTextColor('#FFFFFF')
      .text('CivicRoads', margin + 30, 43);
    pdf.setFontSize(10).text('POTHOLE REPORT RECEIPT', width - margin, 41, { align: 'right' });
    pdf.setDrawColor('#D8DEE6').line(margin, 788, width - margin, 788);
    pdf
      .setFontSize(9)
      .setFont('helvetica', 'normal')
      .setTextColor(slate)
      .text('Private receipt  /  ' + r.complaintCode, margin, 808)
      .text('Page ' + pdf.getNumberOfPages(), width - margin, 808, { align: 'right' });
    y = 100;
  }

  function reserve(height: number) {
    if (y + height > 770) {
      pdf.addPage();
      pageHeader();
    }
  }

  // Use browser text shaping for names or addresses outside the PDF base font.
  const lineCanvas = document.createElement('canvas');
  lineCanvas.width = Math.ceil(body * 3);
  lineCanvas.height = 60;
  const ctx = lineCanvas.getContext('2d')!;
  ctx.scale(3, 3);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = navy;
  function field(label: string, value: string) {
    reserve(42);
    pdf.setFont('helvetica', 'bold').setTextColor(slate).setFontSize(9).text(label.toUpperCase(), margin, y);
    y += 18;
    pdf.setTextColor(navy).setFont('helvetica', 'normal').setFontSize(12);
    for (const paragraph of value.split(/\r?\n/)) {
      if (/^[ -~]*$/.test(paragraph)) {
        for (const line of pdf.splitTextToSize(paragraph, body)) {
          reserve(17);
          pdf.text(line, margin, y);
          y += 17;
        }
      } else {
        let line = '';
        const draw = () => {
          reserve(20);
          ctx.clearRect(0, 0, body + 1, 20);
          ctx.fillText(line, 0, 14);
          pdf.addImage(lineCanvas, 'PNG', margin, y - 14, body, 20);
          y += 20;
        };
        const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(paragraph);
        for (const { segment } of segments) {
          if (ctx.measureText(line + segment).width > body) {
            draw();
            line = '';
          }
          line += segment;
        }
        draw();
      }
    }
    y += 9;
  }

  pageHeader();
  pdf.setFillColor('#F3F5F8').roundedRect(margin, y - 6, body, 70, 5, 5, 'F');
  pdf
    .setFontSize(9)
    .setTextColor(slate)
    .setFont('helvetica', 'bold')
    .text('TRACKING ID', margin + 14, y + 15)
    .text('SUBMITTED', 330, y + 15);
  pdf
    .setFontSize(12)
    .setTextColor(navy)
    .text(r.submitted, 330, y + 41);
  pdf
    .setFont('courier', 'bold')
    .setFontSize(r.complaintCode.length > 16 ? 15 : 21)
    .text(r.complaintCode, margin + 14, y + 42);
  y += 92;
  field('Full name', r.name);
  field('Location', 'Latitude  ' + r.latitude + '     /     Longitude  ' + r.longitude);
  if (r.address) field('Address or landmark', r.address);

  // Re-encode locally to preserve orientation and exclude the source file's EXIF.
  const scale = Math.min(body / photo.naturalWidth, 245 / photo.naturalHeight);
  const w = photo.naturalWidth * scale,
    h = photo.naturalHeight * scale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * 2));
  canvas.height = Math.max(1, Math.round(h * 2));
  const image = canvas.getContext('2d')!;
  image.fillStyle = 'white';
  image.fillRect(0, 0, canvas.width, canvas.height);
  image.drawImage(photo, 0, 0, canvas.width, canvas.height);
  reserve(h + 32);
  pdf.setFont('helvetica', 'bold').setFontSize(9).setTextColor(slate).text('SUBMITTED PHOTO', margin, y);
  pdf.setFillColor('#F3F5F8').rect(margin, y + 10, body, h, 'F');
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (width - w) / 2, y + 10, w, h);
  y += h + 34;
  if (r.description) field('Description', r.description);
  reserve(35);
  pdf
    .setFont('helvetica', 'normal')
    .setFontSize(10)
    .setTextColor(slate)
    .text('Keep your tracking ID private. Use it to check progress on CivicRoads.', margin, y);
  pdf.save('CivicRoads-' + r.complaintCode + '.pdf');
}
