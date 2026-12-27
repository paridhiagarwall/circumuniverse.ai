const signatures = {
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
};
export const imageLimit = 300000;
// The declared type must match the file's own first bytes.
export function decodeImage(mime, data) {
  if (!Object.hasOwn(signatures, mime) || typeof data !== "string" || data.length > 400000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data))
    return null;
  const bytes = Buffer.from(data, "base64");
  return bytes.length >= 12 && bytes.length <= imageLimit && signatures[mime](bytes) ? bytes : null;
}
