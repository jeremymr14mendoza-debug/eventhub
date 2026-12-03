import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// PDF simple y legible a partir de las mismas filas del reporte (tabla de 1 a N columnas).
export async function rowsToPdf(title, rows) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595; const H = 842; const M = 40; const lineH = 15;
  let page = doc.addPage([W, H]);
  let y = H - M;

  const clean = (s) => String(s ?? '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?'); // Helvetica estándar = WinAnsi
  const fit = (text, size, maxW, f) => {
    let t = clean(text);
    while (t.length > 1 && f.widthOfTextAtSize(t, size) > maxW) t = t.slice(0, -1); // recorta para que quepa en la columna
    return t;
  };
  const ensure = () => { if (y < M + lineH) { page = doc.addPage([W, H]); y = H - M; } };

  page.drawText(clean(title), { x: M, y, size: 18, font: bold, color: rgb(0.31, 0.27, 0.9) });
  y -= 30;

  for (const row of rows) {
    ensure();
    if (row.length === 0) { y -= lineH / 2; continue; }
    if (row.length === 1) { // título de sección
      page.drawText(fit(row[0], 13, W - 2 * M, bold), { x: M, y, size: 13, font: bold }); y -= lineH + 3; continue;
    }
    const colW = (W - 2 * M) / row.length;
    // Encabezado de tabla = primera fila con ese número de columnas (>3); en pares "etiqueta/valor" la etiqueta va en negrita.
    const isHeader = row.length > 3 && rows.find((r) => r.length === row.length) === row;
    row.forEach((cell, i) => {
      const f = isHeader || (row.length === 2 && i === 0) ? bold : font;
      page.drawText(fit(cell, 9, colW - 6, f), { x: M + i * colW, y, size: 9, font: f });
    });
    y -= lineH;
  }
  return doc.save();
}
