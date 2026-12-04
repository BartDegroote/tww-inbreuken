import assert from "node:assert/strict";
import { test } from "node:test";

import { verliesvrijeAfstappingPdfJpeg } from "../lib/afstapping-pdf-jpeg";

// Zelfgemaakt kleurtestbeeld (8 × 12 pixels), één baseline-scan met een gewone JFIF-kop.
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAMAAgDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAUG/8QAHRAAAgICAwEAAAAAAAAAAAAAAQIDEQASBAUxQf/EABUBAQEAAAAAAAAAAAAAAAAAAAMF/8QAGxEAAgMAAwAAAAAAAAAAAAAAAQIAAxEEUWH/2gAMAwEAAhEDEQA/AM5DxIH6szMlyaMbs/Lxk4TShNBI4TzUMaxjMwIGCUePTZWzl23To8HU/9k=", "base64");

function segment(marker: number, inhoud: Buffer) {
  const kop = Buffer.from([0xff, marker, 0, 0]);
  kop.writeUInt16BE(inhoud.length + 2, 2);
  return Buffer.concat([kop, inhoud]);
}

function metSegmenten(...segmenten: Buffer[]) {
  const naJfifKop = 20;
  return Buffer.concat([jpeg.subarray(0, naJfifKop), ...segmenten, jpeg.subarray(naJfifKop)]);
}

function exif(orientatie: number, kleurruimte: number, littleEndian: boolean) {
  const tiff = Buffer.alloc(58);
  const short = littleEndian ? tiff.writeUInt16LE.bind(tiff) : tiff.writeUInt16BE.bind(tiff);
  const long = littleEndian ? tiff.writeUInt32LE.bind(tiff) : tiff.writeUInt32BE.bind(tiff);
  short(littleEndian ? 0x4949 : 0x4d4d, 0);
  short(42, 2);
  long(8, 4);
  short(2, 8);
  short(0x0112, 10); short(3, 12); long(1, 14); short(orientatie, 18);
  short(0x8769, 22); short(4, 24); long(1, 26); long(40, 30);
  short(1, 40);
  short(0xa001, 42); short(3, 44); long(1, 46); short(kleurruimte, 50);
  return segment(0xe1, Buffer.concat([Buffer.from("Exif\0\0"), tiff]));
}

test("Een geschikte JPEG houdt dezelfde fotobytes; Exif en commentaren verdwijnen", () => {
  for (const littleEndian of [true, false]) {
    const bron = metSegmenten(exif(1, 1, littleEndian), segment(0xfe, Buffer.from("Fictieve locatie en apparaat")));
    const origineel = verliesvrijeAfstappingPdfJpeg(bron, 8, 12, jpeg.length);
    assert.deepEqual(origineel, new Uint8Array(jpeg));
  }
});

test("Een ongemarkeerde YCbCr-JPEG werkt ook zonder JFIF-kop", () => {
  const zonderJfif = Buffer.concat([jpeg.subarray(0, 2), jpeg.subarray(20)]);
  assert.deepEqual(verliesvrijeAfstappingPdfJpeg(zonderJfif, 8, 12, 1000), new Uint8Array(zonderJfif));
});

test("Rotatie, spiegeling, onbekende kleur, ICC-profielen en XMP gaan via canvas", () => {
  for (const orientatie of [2, 3, 4, 5, 6, 7, 8]) {
    assert.equal(verliesvrijeAfstappingPdfJpeg(metSegmenten(exif(orientatie, 1, true)), 8, 12, 1000), null);
  }
  for (const metadata of [
    exif(1, 65535, false),
    segment(0xe2, Buffer.from("ICC_PROFILE\0")),
    segment(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0")),
  ]) {
    assert.equal(verliesvrijeAfstappingPdfJpeg(metSegmenten(metadata), 8, 12, 1000), null);
  }
});

test("Verkeerde afmetingen, grotere JPEG’s en afgebroken beelden worden niet overgenomen", () => {
  assert.equal(verliesvrijeAfstappingPdfJpeg(jpeg, 12, 8, 1000), null);
  assert.equal(verliesvrijeAfstappingPdfJpeg(jpeg, 8, 12, jpeg.length - 1), null);
  assert.equal(verliesvrijeAfstappingPdfJpeg(jpeg.subarray(0, -2), 8, 12, 1000), null);
  assert.equal(verliesvrijeAfstappingPdfJpeg(Buffer.concat([jpeg, Buffer.from("extra bytes")]), 8, 12, 1000), null);
  const beschadigd = exif(1, 1, true);
  beschadigd.writeUInt32LE(0xffffffff, 14);
  assert.equal(verliesvrijeAfstappingPdfJpeg(metSegmenten(beschadigd), 8, 12, 1000), null);
});
