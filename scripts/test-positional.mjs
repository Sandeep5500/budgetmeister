import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { readFile } from "node:fs/promises";

// Custom pagerender that returns items with position info as JSON lines per page.
function renderPage(pageData) {
  return pageData.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false })
    .then((textContent) => {
      const items = textContent.items.map((it) => ({
        s: it.str,
        x: it.transform[4],
        y: it.transform[5],
        w: it.width,
      }));
      // Group by Y (within 1pt tolerance), sort each row by X, join, then newline.
      items.sort((a, b) => b.y - a.y || a.x - b.x);
      const rows = [];
      let cur = [];
      let curY = null;
      for (const it of items) {
        if (curY === null || Math.abs(curY - it.y) < 1.0) {
          cur.push(it);
          if (curY === null) curY = it.y;
        } else {
          rows.push(cur);
          cur = [it];
          curY = it.y;
        }
      }
      if (cur.length) rows.push(cur);
      return rows.map((row) => row.sort((a, b) => a.x - b.x).map((it) => `${it.x.toFixed(0)}:${it.s}`).join(" | ")).join("\n");
    });
}

const buf = await readFile("./20260527-statements-8162-.pdf");
const data = await pdfParse(buf, { pagerender: renderPage });
console.log(data.text);
