/**
 * Decode a UTF-16 encoded File to a plain string.
 * Tally exports all files (ASCII .txt and HTML .html) in UTF-16 with BOM.
 */
export function decodeUtf16(buffer: ArrayBuffer): string {
  const decoder = new TextDecoder("utf-16");
  return decoder.decode(buffer);
}
