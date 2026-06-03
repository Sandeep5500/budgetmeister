import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { readFile } from "node:fs/promises";

const buf = await readFile("./20260527-statements-8162-.pdf");
const data = await pdfParse(buf);
console.log("PAGES:", data.numpages);
console.log("--- TEXT START ---");
console.log(data.text);
console.log("--- TEXT END ---");
