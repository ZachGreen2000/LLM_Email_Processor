import axios from "axios";
import * as cheerio from "cheerio";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import pdfParse from "pdf-parse";
import { extractUpdateFromPage } from "./EmailExtractionFunctions/llmExtraction.js";

// this function takes a URL, fetches the page content, removes navigation and scripts, and returns the cleaned text
export async function scrapePage(url) {
  const response = await axios.get(url);

  const $ = cheerio.load(response.data);

  // Remove navigation + scripts
  $("script").remove();
  $("style").remove();
  $("nav").remove();
  $("footer").remove();

  const text = $("body").text();

  // find PDF links
  const pdfUrls = collectPdfLinks(text, url);
  if (pdfUrls.length > 0) {
    for (const pdfUrl of pdfUrls) {
      // fetch headers or the file to compute a hash
      const resp = await axios.get(pdfUrl, { responseType: "arraybuffer" });
      const hash = checksum(resp.data);

      if (pdfStore.isNew(pdfUrl, hash)) {
        const local = await downloadPdf(pdfUrl, path.join("Outputs", "pdfs"));
        const pdfText = await extractTextFromPdf(local);

        // do whatever you do with PDF text: save to disk,
        // push into your LLM pipeline, etc.
        console.log("new pdf processed:", pdfUrl);
        const extracted = await extractUpdateFromPage(pageText, url); // send to LLM for structured extraction
        // If not relevant, skip    
        if (!extracted.relevant) {
            console.log("Page not relevant, skipping:", url);
            await deletePdf(pdfUrl);
        }else {
          pdfStore.save();
          return pdfText; // exits when its a pdf
        }       
      }
    }
  }

  return text
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 12000); // keep tokens manageable
}

// below is the code for PDF parsing for when pages have pdf downloads

/**
 * grab every `<a>` whose href ends in “.pdf”, return absolute URLs
 */
export function collectPdfLinks(html, baseUrl) {
  const $ = cheerio.load(html);
  const links = [];
  $("a[href$='.pdf']").each((i, el) => {
    let href = $(el).attr("href");
    if (!href) return;
    href = new URL(href, baseUrl).toString();
    links.push(href);
  });
  return links;
}

/**
 * download a PDF and return the local filename
 */
export async function downloadPdf(pdfUrl, outDir) {
  const { data } = await axios.get(pdfUrl, { responseType: "arraybuffer" });
  const fileName = path.join(outDir, path.basename(new URL(pdfUrl).pathname));
  await fs.promises.writeFile(fileName, data);
  return fileName;
}

/**
 * remove a previously‑downloaded PDF (and optionally its .txt
 * extraction) from the Outputs folder.
 */
export async function deletePdf(pdfUrl, outDir = "Outputs/pdfs") {
  const fileName = path.basename(new URL(pdfUrl).pathname);
  const full = path.join(outDir, fileName);
  if (await fs.promises
    .access(full)
    .then(() => true)
    .catch(() => false)) {
    await fs.promises.unlink(full);
  }
}

/**
 * compute a checksum so we can compare “newness”
 */
export function checksum(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * basic JSON store for last‑seen metadata
 */
export class PdfStore {
  constructor(file = "pdfs.json") {
    this.file = file;
    this.data = {};
    try {
      this.data = JSON.parse(fs.readFileSync(this.file, "utf8"));
    } catch (e) {}
  }
  save() {
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }
  isNew(url, hash) {
    if (this.data[url] !== hash) {
      this.data[url] = hash;
      return true;
    }
    return false;
  }
}

/**
 * pull text from a local PDF file
 */
export async function extractTextFromPdf(filePath) {
  const data = await fs.promises.readFile(filePath);
  const result = await pdfParse(data);
  return result.text;
}