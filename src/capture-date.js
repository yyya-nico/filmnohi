import { createReader } from "exifreader/core";
import { avif, heic, jpeg, jxl, png, tiff, webp } from "exifreader/formats";
import { DateTimeOriginal } from "exifreader/tags/exif";

const reader = createReader({
  formats: [avif, heic, jpeg, jxl, png, tiff, webp],
  tags: [DateTimeOriginal]
});

export async function readCaptureDate(file) {
  try {
    const tags = await reader.load(await file.arrayBuffer());
    const timestamp = tags.exif?.DateTimeOriginal?.value?.[0];
    const match = /^(\d{4}):(\d{2}):(\d{2}) (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.exec(timestamp);
    if (!match || match[1] === "0000") return;

    const [, year, month, day] = match;
    const date = `${year}-${month}-${day}`;
    // Check the calendar date without applying a time-zone offset to the capture time.
    const midnight = new Date(`${date}T00:00:00Z`);
    if (!Number.isNaN(midnight.getTime()) && midnight.toISOString().startsWith(date)) return date;
  } catch {
    // Missing or unreadable metadata must not prevent opening the image.
  }
}
