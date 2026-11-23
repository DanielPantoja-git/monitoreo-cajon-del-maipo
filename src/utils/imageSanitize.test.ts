import { describe, expect, it } from 'vitest';
import { findJpegMetadata } from './imageSanitize';

const seg = (marker: number, payload: number[]) => {
  const len = payload.length + 2;
  return [0xff, marker, len >> 8, len & 0xff, ...payload];
};
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const jpeg = (...segments: number[][]) =>
  new Uint8Array([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0, 2, 0xff, 0xd9]);

describe('findJpegMetadata', () => {
  it('JPEG limpio (solo JFIF) no tiene metadatos', () => {
    expect(findJpegMetadata(jpeg(seg(0xe0, ascii('JFIF\0'))))).toEqual([]);
  });
  it('detecta EXIF (donde vive el GPS)', () => {
    expect(findJpegMetadata(jpeg(seg(0xe0, ascii('JFIF\0')), seg(0xe1, ascii('Exif\0\0MM'))))).toEqual(['EXIF']);
  });
  it('detecta XMP e IPTC', () => {
    expect(findJpegMetadata(jpeg(seg(0xe1, ascii('http://ns.adobe.com/xap/')), seg(0xed, ascii('Photoshop'))))).toEqual(['XMP', 'IPTC']);
  });
  it('rechaza lo que no es JPEG', () => {
    expect(findJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toEqual(['no es JPEG']);
  });
});
