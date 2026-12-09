import { strToU8, zipSync } from 'fflate';
import type { CellObject, SheetData } from 'write-excel-file/browser';
import { downloadBlob } from './lib/utils';
import { buildOrganizationPdf } from './organizationReportPdf';

type ReportCell = string | number;
type ReportTable = {
  title?: string;
  columns: readonly string[];
  rows: readonly (readonly ReportCell[])[];
};
export type OrganizationReportDocument = {
  filename: string;
  companyName: string;
  logo?: string;
  title: string;
  details?: readonly (readonly [string, string])[];
  tables: readonly ReportTable[];
};

type ReportLogo = { png: Blob; width: number; height: number };
type ReportFormat = 'xlsx' | 'pdf' | 'docx';

async function loadReportLogo(src?: string) {
  if (!src) return undefined;
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

async function encodeReportLogo(image: HTMLImageElement): Promise<ReportLogo> {
  const ratio = Math.min(1, 320 / image.naturalWidth, 140 / image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The company logo could not be rendered.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('The company logo could not be exported.'));
    }, 'image/png');
  });
  const displayRatio = Math.min(1, 152 / canvas.width, 56 / canvas.height);
  return { png, width: canvas.width * displayRatio, height: canvas.height * displayRatio };
}

async function buildOrganizationExcel(report: OrganizationReportDocument, logo?: ReportLogo) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const count = Math.max(2, ...report.tables.map(table => table.columns.length));
  const widths = Array.from({ length: count }, () => 16);
  const heading = (value: string, style: CellObject) => [{ ...style, value, columnSpan: count }, ...Array<null>(count - 1).fill(null)];
  const data: SheetData = [];
  if (logo) data.push([{ height: Math.ceil(logo.height * 0.75) + 8 }]);
  data.push(heading(report.companyName, { fontSize: 17, fontWeight: 'bold', textColor: '#192C24', height: 32, wrap: true }),
    heading(report.title, { fontSize: 13, fontWeight: 'bold', textColor: '#206348', height: 24, wrap: true }));
  for (const [label, value] of report.details ?? []) {
    data.push(heading(`${label}: ${value}`, { fontSize: 10, textColor: '#43574D', height: 20, wrap: true }));
  }
  for (const table of report.tables) {
    data.push([]);
    if (table.title) data.push(heading(table.title, { fontWeight: 'bold', textColor: '#206348', height: 22, wrap: true }));
    data.push(table.columns.map((value, index) => {
      widths[index] = Math.max(widths[index], Math.min(46, value.length + 4));
      return { value, fontWeight: 'bold', backgroundColor: '#E5F1EA', textColor: '#192C24', wrap: true, height: 28 };
    }));
    for (const row of table.rows) {
      data.push(row.map((value, index) => {
        const length = Math.max(...String(value).split(/\r?\n/u).map((line) => line.length));
        widths[index] = Math.max(widths[index], Math.min(46, length + 3));
        return { value, type: typeof value === 'number' ? Number : String, alignVertical: 'top', wrap: true };
      }));
    }
  }
  return writeXlsxFile(data, {
    sheet: 'Report', showGridLines: false, columns: widths.map(width => ({ width })),
    orientation: count >= 6 ? 'landscape' : undefined,
    images: logo ? [{ content: logo.png, contentType: 'image/png', width: logo.width, height: logo.height, dpi: 96,
      anchor: { row: 1, column: 1 }, offsetX: 4, offsetY: 4, title: 'Company logo', description: report.companyName }] : undefined,
  }).toBlob();
}

const relationshipsNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
const officeRelationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const wordMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function xmlText(value: ReportCell) {
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function wordParagraph(value: ReportCell, { bold = false, points = 10, color = '192C24', heading = false } = {}) {
  const content = xmlText(value).split(/\r\n?|\n/u).map(line => `<w:t xml:space="preserve">${line}</w:t>`).join('<w:br/>');
  return `<w:p><w:pPr>${heading ? '<w:keepNext/>' : ''}<w:spacing w:after="100"/></w:pPr><w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${points * 2}"/><w:szCs w:val="${points * 2}"/></w:rPr>${content}</w:r></w:p>`;
}

function wordTable(table: ReportTable, contentWidth: number) {
  const width = Math.floor(contentWidth / Math.max(table.columns.length, 1));
  const border = '<w:top w:val="single" w:sz="4" w:color="C4D6CA"/><w:left w:val="single" w:sz="4" w:color="C4D6CA"/><w:bottom w:val="single" w:sz="4" w:color="C4D6CA"/><w:right w:val="single" w:sz="4" w:color="C4D6CA"/><w:insideH w:val="single" w:sz="4" w:color="C4D6CA"/><w:insideV w:val="single" w:sz="4" w:color="C4D6CA"/>';
  const row = (cells: readonly ReportCell[], header: boolean) => `<w:tr>${header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells.map(value =>
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:fill="E5F1EA"/>' : ''}</w:tcPr>${wordParagraph(value, { bold: header })}</w:tc>`,
  ).join('')}</w:tr>`;
  const grid = table.columns.map(() => `<w:gridCol w:w="${width}"/>`).join('');
  const title = table.title ? wordParagraph(table.title, { points: 12, bold: true, color: '206348', heading: true }) : '';
  return `${title}<w:tbl><w:tblPr><w:tblW w:w="${contentWidth}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${row(table.columns, true)}${table.rows.map(cells => row(cells, false)).join('')}</w:tbl><w:p/>`;
}

function wordLogo(logo: ReportLogo) {
  const width = Math.round(logo.width * 9525);
  const height = Math.round(logo.height * 9525);
  return `<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="${width}" cy="${height}"/><wp:docPr id="1" name="Company logo"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="Company logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="logo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

async function buildOrganizationWord(report: OrganizationReportDocument, logo?: ReportLogo) {
  const landscape = report.tables.some(table => table.columns.length >= 6);
  const [width, height] = landscape ? [16838, 11906] : [11906, 16838];
  const margin = 800;
  const content = [logo ? wordLogo(logo) : '', wordParagraph(report.companyName, { points: 17, bold: true, heading: true }),
    wordParagraph(report.title, { points: 13, bold: true, color: '206348', heading: true }),
    ...(report.details ?? []).map(([label, value]) => wordParagraph(`${label}: ${value}`, { heading: true })),
    ...report.tables.map(table => wordTable(table, width - margin * 2))].join('');
  const document = `${xmlHeader}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${officeRelationships}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${content}<w:sectPr><w:pgSz w:w="${width}" w:h="${height}"${landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`${xmlHeader}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${logo ? '<Default Extension="png" ContentType="image/png"/>' : ''}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    '_rels/.rels': strToU8(`${xmlHeader}<Relationships xmlns="${relationshipsNamespace}"><Relationship Id="document" Type="${officeRelationships}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/document.xml': strToU8(document),
  };
  if (logo) {
    files['word/_rels/document.xml.rels'] = strToU8(`${xmlHeader}<Relationships xmlns="${relationshipsNamespace}"><Relationship Id="logo" Type="${officeRelationships}/image" Target="media/company-logo.png"/></Relationships>`);
    files['word/media/company-logo.png'] = new Uint8Array(await logo.png.arrayBuffer());
  }
  const bytes = zipSync(files, { level: 6 });
  return new Blob([new Uint8Array(bytes).buffer], { type: wordMime });
}

export async function downloadOrganizationReport(report: OrganizationReportDocument, format: ReportFormat) {
  const image = await loadReportLogo(report.logo);
  if (format === 'pdf') {
    downloadBlob(`${report.filename}.pdf`, await buildOrganizationPdf(report, image));
    return;
  }
  const logo = image ? await encodeReportLogo(image) : undefined;
  const file = format === 'xlsx' ? await buildOrganizationExcel(report, logo) : await buildOrganizationWord(report, logo);
  downloadBlob(`${report.filename}.${format}`, file);
}
