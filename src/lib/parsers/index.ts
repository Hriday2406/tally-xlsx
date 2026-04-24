import { decodeUtf16 } from "./decode";
import { parseCsv } from "./csv-parser";
import { parseHtml } from "./html-parser";
import type { ParseResult } from "./types";

export async function parseFile(file: File): Promise<ParseResult> {
  const buffer = await file.arrayBuffer();
  const text = decodeUtf16(buffer);
  const ext = file.name.split(".").pop()?.toLowerCase();

  if (ext === "html" || ext === "htm") {
    return parseHtml(text, file.name);
  }
  return parseCsv(text, file.name);
}

export type { ParseResult, TallyRow } from "./types";
