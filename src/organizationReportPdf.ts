import type { OrganizationReportDocument } from './organizationReportExport';

const pageScale = 2;
const margin = 36;
const cellPadding = 5;
const lineHeight = 13;
const fontFamily = 'Manrope, "Myanmar Text", "Noto Sans Myanmar", Arial, sans-serif';
const cellFont = `9px ${fontFamily}`;
const columnFont = `bold 9px ${fontFamily}`;

function wrapText(context: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/u)) {
    let line = '';
    for (const word of paragraph.match(/\S+/gu) ?? []) {
      const combined = line ? `${line} ${word}` : word;
      if (context.measureText(combined).width <= width) {
        line = combined;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      if (context.measureText(word).width <= width) continue;

      line = '';
      const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word);
      for (const { segment } of graphemes) {
        if (line && context.measureText(line + segment).width > width) {
          lines.push(line);
          line = '';
        }
        line += segment;
      }
    }
    lines.push(line);
  }
  return lines;
}

function jpegBytes(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('The PDF page could not be created.'));
    }, 'image/jpeg', 0.94);
  }).then(blob => blob.arrayBuffer());
}

function imagePagesToPdf(pages: readonly ArrayBuffer[], width: number, height: number) {
  const encoder = new TextEncoder();
  const parts: ArrayBuffer[] = [];
  const offsets = [0];
  let size = 0;

  function append(value: string | ArrayBuffer) {
    const buffer = typeof value === 'string' ? encoder.encode(value).buffer : value;
    parts.push(buffer);
    size += buffer.byteLength;
  }

  function startObject(id: number) {
    offsets[id] = size;
    append(`${id} 0 obj\n`);
  }

  append('%PDF-1.4\n%âãÏÓ\n');
  startObject(1);
  append('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  startObject(2);
  append(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ')}] >>\nendobj\n`);
  pages.forEach((page, index) => {
    const id = 3 + index * 3;
    const content = `q\n${width} 0 0 ${height} 0 0 cm\n/PageImage Do\nQ\n`;
    startObject(id);
    append(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /PageImage ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>\nendobj\n`);

    startObject(id + 1);
    append(`<< /Type /XObject /Subtype /Image /Width ${width * pageScale} /Height ${height * pageScale} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.byteLength} >>\nstream\n`);
    append(page);
    append('\nendstream\nendobj\n');

    startObject(id + 2);
    append(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
  });

  const xref = size;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function buildOrganizationPdf(report: OrganizationReportDocument, logo?: HTMLImageElement): Promise<Blob> {
  const landscape = report.tables.some(table => table.columns.length >= 6);
  const [width, height] = landscape ? [842, 595] : [595, 842];
  const bodyWidth = width - 2 * margin;
  const bodyBottom = height - margin;
  const pages: ArrayBuffer[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = width * pageScale;
  canvas.height = height * pageScale;
  const drawingContext = canvas.getContext('2d', { alpha: false });
  if (!drawingContext) throw new Error('PDF export requires a canvas-capable browser.');
  const context = drawingContext;
  context.setTransform(pageScale, 0, 0, pageScale, 0, 0);
  context.textBaseline = 'top';

  let y = margin;
  let bodyTop = margin;
  function lines(text: string, columnWidth: number, font: string) {
    context.font = font;
    return wrapText(context, text, columnWidth);
  }

  function write(linesToDraw: readonly string[], x: number, top: number, pitch: number, font: string, color: string) {
    context.font = font;
    context.fillStyle = color;
    linesToDraw.forEach((line, index) => context.fillText(line, x, top + index * pitch));
  }

  function startPage() {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    const hasLogo = logo && logo.naturalWidth > 0 && logo.naturalHeight > 0;
    const titleX = hasLogo ? margin + 112 : margin;
    const titleWidth = width - margin - titleX;
    if (hasLogo) {
      const ratio = Math.min(100 / logo.naturalWidth, 36 / logo.naturalHeight);
      context.drawImage(logo, margin, margin, logo.naturalWidth * ratio, logo.naturalHeight * ratio);
    }
    const companyFont = `bold 14px ${fontFamily}`;
    const titleFont = `bold 12px ${fontFamily}`;
    const company = lines(report.companyName, titleWidth, companyFont);
    const title = lines(report.title, titleWidth, titleFont);
    write(company, titleX, margin, 18, companyFont, '#172e29');
    write(title, titleX, margin + company.length * 18 + 3, 16, titleFont, '#176b57');
    y = Math.max(margin + 42, margin + company.length * 18 + title.length * 16 + 10);
    for (const [name, value] of report.details ?? []) {
      const detail = lines(`${name}: ${value}`, bodyWidth, cellFont);
      write(detail, margin, y, lineHeight, cellFont, '#475d53');
      y += detail.length * lineHeight;
    }
    context.fillStyle = '#95b8a9';
    context.fillRect(margin, y + 3, bodyWidth, 1);
    y += 12;
    bodyTop = y;
  }

  async function finishPage() {
    write([String(pages.length + 1)], width - margin - 12, height - 23, lineHeight, cellFont, '#475d53');
    pages.push(await jpegBytes(canvas));
  }

  async function nextPage() {
    await finishPage();
    startPage();
  }

  function drawRow(cells: readonly string[][], widths: readonly number[], offset: number, count: number, header: boolean, shade: boolean) {
    const rowHeight = count * lineHeight + 2 * cellPadding;
    context.fillStyle = header ? '#e3efe9' : shade ? '#f6f9f7' : '#ffffff';
    context.fillRect(margin, y, bodyWidth, rowHeight);
    context.strokeStyle = '#cfdfd6';
    context.lineWidth = 0.5;
    let x = margin;
    for (const [index, cell] of cells.entries()) {
      context.strokeRect(x, y, widths[index], rowHeight);
      write(cell.slice(offset, offset + count), x + cellPadding, y + cellPadding, lineHeight,
        header ? columnFont : cellFont, '#172e29');
      x += widths[index];
    }
    y += rowHeight;
  }

  startPage();
  for (const table of report.tables) {
    if (!table.columns.length) continue;
    context.font = cellFont;
    const weights = table.columns.map((column, index) => {
      const headerSize = context.measureText(column).width;
      const cellSize = table.rows.reduce((largest, row) =>
        Math.max(largest, context.measureText(String(row[index] ?? '').slice(0, 70)).width), 0);
      return Math.min(180, Math.max(42, headerSize + 18, cellSize + 12));
    });
    const weightSum = weights.reduce((total, weight) => total + weight, 0);
    const widths = weights.map(weight => bodyWidth * weight / weightSum);
    const header = table.columns.map((column, index) => lines(column, widths[index] - cellPadding * 2, columnFont));
    const headerCount = Math.max(...header.map(cell => cell.length));
    const headingFont = `bold 11px ${fontFamily}`;
    const heading = table.title ? lines(table.title, bodyWidth, headingFont) : [];
    const headingHeight = heading.length ? heading.length * 15 + 4 : 0;
    const tableHeaderHeight = headingHeight + headerCount * lineHeight + 2 * cellPadding;
    const freshCapacity = Math.floor((bodyBottom - bodyTop - tableHeaderHeight - 2 * cellPadding) / lineHeight);
    if (freshCapacity < 1) throw new Error('The report header is too tall to fit on a PDF page.');
    if (y + tableHeaderHeight + lineHeight + 2 * cellPadding > bodyBottom) await nextPage();

    function drawTableHeader() {
      write(heading, margin, y, 15, headingFont, '#176b57');
      y += headingHeight;
      drawRow(header, widths, 0, headerCount, true, false);
    }

    drawTableHeader();
    const rows = table.rows.length ? table.rows : [['No matching records']];
    for (const [rowIndex, row] of rows.entries()) {
      const cells = table.columns.map((_, index) => lines(String(row[index] ?? ''), widths[index] - cellPadding * 2, cellFont));
      const count = Math.max(...cells.map(cell => cell.length));
      let offset = 0;
      while (offset < count) {
        let capacity = Math.floor((bodyBottom - y - 2 * cellPadding) / lineHeight);
        if (capacity < 1 || (!offset && count > capacity && count <= freshCapacity)) {
          await nextPage();
          drawTableHeader();
          capacity = freshCapacity;
        }
        const length = Math.min(count - offset, capacity);
        drawRow(cells, widths, offset, length, false, rowIndex % 2 === 1);
        offset += length;
      }
    }
    y += 15;
  }

  await finishPage();
  return imagePagesToPdf(pages, width, height);
}
