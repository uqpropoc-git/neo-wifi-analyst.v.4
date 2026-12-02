// Pembuat laporan PDF A4 tanpa library (font standar Helvetica, teks vektor).
// Karakter di luar Latin-1 (mis. emoji pada SSID) ditulis sebagai "?".

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 40;
const WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500,
  278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];

const NAVY = [0.06, 0.13, 0.27];
const BLUE = [0.02, 0.45, 0.78];
const GREY = [0.38, 0.45, 0.55];
const LIGHT = [0.93, 0.96, 0.98];

export const latin1 = (value) => String(value ?? '')
  .replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/…/g, '...')
  .replace(/[^\x20-\x7E\xA0-\xFF]/gu, '?');

export const textWidth = (value, size, bold = false) => {
  let total = 0;
  for (const ch of latin1(value)) total += WIDTHS[ch.charCodeAt(0) - 32] ?? 556;
  return (total / 1000) * size * (bold ? 1.07 : 1);
};

export function wrap(value, size, maxWidth, bold = false) {
  const lines = [];
  let line = '';
  for (const word of latin1(value).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, bold) > maxWidth) { lines.push(line); line = word; }
    else line = next;
  }
  lines.push(line);
  return lines;
}

const fit = (value, size, maxWidth, bold) => {
  let s = latin1(value);
  if (textWidth(s, size, bold) <= maxWidth) return s;
  while (s && textWidth(`${s}...`, size, bold) > maxWidth) s = s.slice(0, -1);
  return `${s}...`;
};

export class PdfDocument {
  constructor({ footer = '', watermark = '' } = {}) {
    this.footer = footer;
    this.watermark = watermark;
    this.pages = [];
    this.addPage();
  }

  addPage() {
    this.ops = [];
    this.pages.push(this.ops);
    this.y = MARGIN;
    if (this.watermark) {
      this.ops.push(`q 0.86 0.88 0.9 rg BT /F2 64 Tf 0.707 0.707 -0.707 0.707 130 230 Tm (${this.escape(this.watermark)}) Tj ET Q`);
    }
  }

  ensure(height) {
    if (this.y + height > A4.height - MARGIN - 24) { this.addPage(); return true; }
    return false;
  }

  escape(value) { return latin1(value).replace(/[\\()]/g, '\\$&'); }

  rect(x, y, w, h, color) {
    this.ops.push(`${color.join(' ')} rg ${x.toFixed(2)} ${(A4.height - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  text(value, x, y, { size = 10, bold = false, color = NAVY } = {}) {
    this.ops.push(`BT ${color.join(' ')} rg /F${bold ? 2 : 1} ${size} Tf ${x.toFixed(2)} ${(A4.height - y).toFixed(2)} Td (${this.escape(value)}) Tj ET`);
  }

  heading(value) {
    this.ensure(70);
    this.y += 12;
    this.rect(MARGIN, this.y, 3, 14, BLUE);
    this.text(value, MARGIN + 10, this.y + 11.5, { size: 12.5, bold: true });
    this.y += 24;
  }

  paragraph(value, { size = 9.5, color = NAVY, indent = 0 } = {}) {
    for (const line of wrap(value, size, A4.width - 2 * MARGIN - indent)) {
      this.ensure(size + 5);
      this.y += size + 4;
      this.text(line, MARGIN + indent, this.y - 2, { size, color });
    }
    this.y += 2;
  }

  bar(label, value, max, caption) {
    this.ensure(18);
    this.text(label, MARGIN, this.y + 11, { size: 9 });
    this.rect(MARGIN + 130, this.y + 3, 300, 10, LIGHT);
    if (value > 0) this.rect(MARGIN + 130, this.y + 3, 300 * Math.min(1, value / (max || 1)), 10, BLUE);
    this.text(caption, MARGIN + 438, this.y + 11, { size: 9, color: GREY });
    this.y += 17;
  }

  /** columns: [{label, width}] ; header diulang di setiap halaman baru. */
  table(columns, rows, { size = 8 } = {}) {
    const rowHeight = size + 8;
    const total = columns.reduce((a, c) => a + c.width, 0);
    const draw = (cells, bold, fill, color) => {
      if (fill) this.rect(MARGIN, this.y, total, rowHeight, fill);
      let x = MARGIN;
      columns.forEach((c, i) => {
        this.text(fit(cells[i], size, c.width - 6, bold), x + 3, this.y + rowHeight - 5, { size, bold, color });
        x += c.width;
      });
      this.y += rowHeight;
    };
    const header = () => draw(columns.map((c) => c.label), true, NAVY, [1, 1, 1]);
    this.ensure(rowHeight * 3);
    header();
    rows.forEach((row, i) => {
      if (this.ensure(rowHeight)) header();
      draw(row, false, i % 2 ? LIGHT : null, NAVY);
    });
    this.y += 6;
  }

  banner(title, subtitle) {
    this.rect(0, 0, A4.width, 92, NAVY);
    this.rect(0, 92, A4.width, 4, [0.02, 0.71, 0.83]);
    [[0, 10], [9, 18], [18, 28], [27, 38]].forEach(([dx, h]) => this.rect(MARGIN + dx, 62 - h, 6, h, [0.13, 0.83, 0.93]));
    this.text(title, MARGIN + 46, 46, { size: 21, bold: true, color: [1, 1, 1] });
    this.text(subtitle, MARGIN + 46, 64, { size: 11, color: [0.65, 0.85, 0.95] });
    this.y = 112;
  }

  /** Menghasilkan isi file PDF sebagai string biner (satu karakter = satu byte). */
  build() {
    const total = this.pages.length;
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    ];
    const kids = [];
    this.pages.forEach((ops, i) => {
      this.ops = [];
      this.text(this.footer, MARGIN, A4.height - 22, { size: 8, color: GREY });
      this.text(`${i + 1} / ${total}`, A4.width - MARGIN - 30, A4.height - 22, { size: 8, color: GREY });
      const stream = [...ops, ...this.ops].join('\n');
      const contentId = objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      kids.push(objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`));
    });
    objects[1] = `<< /Type /Pages /Count ${total} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`;
    let out = '%PDF-1.4\n';
    const offsets = objects.map((body, i) => {
      const offset = out.length;
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
      return offset;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return out;
  }

  save(filename) {
    const data = this.build();
    // WebView Android tidak bisa mengunduh blob, jadi diserahkan ke aplikasi native.
    if (globalThis.NeoScannerBridge?.savePdf) {
      globalThis.NeoScannerBridge.savePdf(filename, btoa(data.replace(/[^\x00-\xff]/g, '?')));
      return;
    }
    const bytes = Uint8Array.from(data, (c) => c.charCodeAt(0) & 0xff);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
