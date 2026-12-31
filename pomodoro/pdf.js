/* Genera un PDF a partir de un informe ya armado en la página (títulos, párrafos,
   listas, tablas y gráficos SVG simples) y lo comparte o lo descarga.
   No usa window.print(): en el iPhone, las apps instaladas en la pantalla de inicio
   no pueden imprimir, pero sí compartir un archivo (Guardar en Archivos, Mail, WhatsApp). */
(() => {
  'use strict';

  const PAGE = { w: 210, h: 297, margin: 15 };
  const INK = [29, 29, 39], MUTED = [90, 90, 100], RULE = [200, 200, 205], HEAD_BG = [241, 238, 230];

  // Las fuentes estándar del PDF solo tienen caracteres latinos (WinAnsi): se reemplaza el resto.
  function clean(text) {
    return String(text ?? '')
      .replace(/[\u2212\u2012\u2013]/g, '-').replace(/\u2014/g, '-').replace(/\u2248/g, '~')
      .replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u2192]/g, '->').replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, '...')
      .replace(/[^\x20-\x7e\xa0-\xff\n•‹›€]/g, '')
      .replace(/[ \t]+/g, ' ').trim();
  }

  function create(title) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setProperties({ title: clean(title), creator: 'Foco' });
    let y = PAGE.margin;
    const width = PAGE.w - PAGE.margin * 2;
    const ensure = (needed) => {
      if (y + needed <= PAGE.h - PAGE.margin) return;
      doc.addPage();
      y = PAGE.margin;
    };
    const font = (size, style = 'normal', color = INK) => {
      doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color);
    };
    const lineH = (size) => size * 0.3528 * 1.3; // pt -> mm, con interlineado

    function paragraph(text, size = 10, style = 'normal', color = INK, gapAfter = 2) {
      const t = clean(text);
      if (!t) return;
      font(size, style, color);
      for (const line of doc.splitTextToSize(t, width)) {
        ensure(lineH(size));
        doc.text(line, PAGE.margin, y + lineH(size) * 0.75);
        y += lineH(size);
      }
      y += gapAfter;
    }

    function heading(text, level) {
      const size = level === 1 ? 17 : level === 2 ? 12.5 : 11;
      ensure(lineH(size) + 14); // no dejar un título solo al pie de la página
      y += level === 1 ? 0 : 3;
      paragraph(text, size, 'bold', INK, 1);
      if (level === 2) {
        doc.setDrawColor(...INK); doc.setLineWidth(0.5);
        doc.line(PAGE.margin, y, PAGE.margin + width, y);
        y += 2.5;
      }
    }

    function table(rows, headerRows = 1) {
      if (!rows.length) return;
      const cols = Math.max(...rows.map((r) => r.length));
      font(8.5);
      // Ancho de cada columna según su texto más largo (con mínimo y máximo).
      // Mínimo de cada columna: su palabra más larga (en negrita, por los encabezados), para no partir palabras.
      font(8.5, 'bold');
      const minimum = Array.from({ length: cols }, (_, c) => Math.max(12, ...rows.flatMap((r) =>
        clean(r[c] || '').split(/\s+/).map((word) => doc.getTextWidth(word) + 4))));
      font(8.5);
      const natural = Array.from({ length: cols }, (_, c) =>
        Math.max(minimum[c], Math.min(70, ...[Math.max(...rows.map((r) => doc.getTextWidth(clean(r[c] || '')) + 4))])));
      // Repartir el ancho: cada columna recibe su mínimo y el resto se reparte según el ancho natural.
      const minSum = minimum.reduce((a, b) => a + b, 0);
      const extra = natural.map((n, c) => n - minimum[c]), extraSum = extra.reduce((a, b) => a + b, 0);
      const widths = minSum >= width
        ? minimum.map((m) => m * width / minSum)
        : minimum.map((m, c) => m + (extraSum ? extra[c] * Math.min(1, (width - minSum) / extraSum) : 0));
      const spare = width - widths.reduce((a, b) => a + b, 0);
      if (spare > 0) widths.forEach((w, c) => { widths[c] = w + spare * w / (width - spare); });
      const pad = 1.6, lh = lineH(8.5);
      rows.forEach((row, ri) => {
        const isHead = ri < headerRows;
        font(8.5, isHead ? 'bold' : 'normal');
        const cells = widths.map((w, c) => doc.splitTextToSize(clean(row[c] || ''), w - pad * 2));
        const h = Math.max(...cells.map((l) => l.length)) * lh + pad * 2;
        ensure(h);
        let x = PAGE.margin;
        cells.forEach((lines, c) => {
          if (isHead) { doc.setFillColor(...HEAD_BG); doc.rect(x, y, widths[c], h, 'F'); }
          doc.setDrawColor(...RULE); doc.setLineWidth(0.2); doc.rect(x, y, widths[c], h);
          doc.setTextColor(...INK);
          lines.forEach((line, li) => doc.text(line, x + pad, y + pad + lh * (li + 0.75)));
          x += widths[c];
        });
        y += h;
      });
      y += 3;
    }

    // Dibuja un SVG sencillo (líneas, polilíneas, círculos y textos) respetando su viewBox.
    function svg(node) {
      const vb = (node.getAttribute('viewBox') || '0 0 100 50').split(/[\s,]+/).map(Number);
      const scale = width / vb[2], h = vb[3] * scale;
      ensure(h + 2);
      const X = (v) => PAGE.margin + (Number(v) - vb[0]) * scale, Y = (v) => y + (Number(v) - vb[1]) * scale;
      const color = (n) => {
        const cls = n.getAttribute('class') || '';
        if (/grid/.test(cls)) return [225, 225, 228];
        if (/dose/.test(cls)) return [90, 90, 160];
        if (/curve|dot|bar/.test(cls)) return [138, 90, 18];
        return MUTED;
      };
      for (const n of node.querySelectorAll('line, polyline, circle, rect, text')) {
        const c = color(n);
        doc.setDrawColor(...c); doc.setFillColor(...c);
        const cls = n.getAttribute('class') || '';
        if (n.tagName === 'line') {
          doc.setLineWidth(0.25);
          if (/dose/.test(cls)) doc.setLineDashPattern([1.2, 1], 0);
          doc.line(X(n.getAttribute('x1')), Y(n.getAttribute('y1')), X(n.getAttribute('x2')), Y(n.getAttribute('y2')));
          doc.setLineDashPattern([], 0);
        } else if (n.tagName === 'rect') {
          doc.rect(X(n.getAttribute('x')), Y(n.getAttribute('y')), Number(n.getAttribute('width')) * scale, Number(n.getAttribute('height')) * scale, 'F');
        } else if (n.tagName === 'polyline') {
          const pts = (n.getAttribute('points') || '').trim().split(/\s+/).map((p) => p.split(',').map(Number));
          doc.setLineWidth(0.7);
          for (let i = 1; i < pts.length; i++) doc.line(X(pts[i - 1][0]), Y(pts[i - 1][1]), X(pts[i][0]), Y(pts[i][1]));
        } else if (n.tagName === 'circle') {
          doc.circle(X(n.getAttribute('cx')), Y(n.getAttribute('cy')), Math.max(0.6, Number(n.getAttribute('r')) * scale), 'F');
        } else {
          font(7, /dose/.test(cls) ? 'bold' : 'normal', c);
          const anchor = n.getAttribute('text-anchor');
          doc.text(clean(n.textContent), X(n.getAttribute('x')), Y(n.getAttribute('y')),
            { align: anchor === 'end' ? 'right' : anchor === 'middle' ? 'center' : 'left' });
        }
      }
      y += h + 2;
    }

    function walk(node) {
      for (const child of node.children) {
        const tag = child.tagName.toLowerCase();
        const cls = child.getAttribute('class') || '';
        if (tag === 'h1') heading(child.textContent, 1);
        else if (tag === 'h2') heading(child.textContent, 2);
        else if (tag === 'h3') {
          // El título va en la misma página que su gráfica.
          const next = child.nextElementSibling;
          if (next?.tagName.toLowerCase() === 'svg') { const vb = next.getAttribute('viewBox').split(/[\s,]+/).map(Number); ensure(vb[3] * width / vb[2] + lineH(11) + 8); }
          heading(child.textContent, 3);
        }
        else if (tag === 'p') paragraph(child.textContent, /note|meta/.test(cls) ? 8.5 : 10, 'normal', /note|meta/.test(cls) ? MUTED : INK);
        else if (tag === 'dl') {
          const rows = [];
          for (const dt of child.querySelectorAll('dt')) rows.push([dt.textContent, dt.nextElementSibling?.textContent || '']);
          table(rows, 0);
        } else if (tag === 'table') {
          const head = [...child.querySelectorAll('thead tr')].map((tr) => [...tr.children].map((c) => c.textContent));
          const body = [...child.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent));
          table([...head, ...body], head.length);
        } else if (tag === 'svg') svg(child);
        else if (tag === 'ol' || tag === 'ul') {
          [...child.children].forEach((li, i) => paragraph((tag === 'ol' ? (i + 1) + '. ' : '• ') + li.textContent, 8.5, 'normal', INK, 1));
          y += 2;
        } else walk(child);
      }
    }

    function footer() {
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        font(7.5, 'normal', MUTED);
        doc.text(clean(title) + ' · página ' + i + ' de ' + pages, PAGE.w / 2, PAGE.h - 7, { align: 'center' });
      }
    }

    return { doc, walk, footer };
  }

  async function share(element, filename, title) {
    if (!window.jspdf) throw new Error('jsPDF no está disponible');
    const { doc, walk, footer } = create(title);
    walk(element);
    footer();
    const blob = doc.output('blob');
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return 'shared';
      } catch (err) {
        if (err?.name === 'AbortError') return 'cancelled';
      }
    }
    // Sin hoja de compartir: descargar el archivo.
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return 'downloaded';
  }

  window.FocoPDF = { share };
})();
