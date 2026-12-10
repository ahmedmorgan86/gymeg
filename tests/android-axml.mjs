// Reads the version facts out of a built APK's binary AndroidManifest.xml.
//
// An APK carries a compiled (binary XML) manifest, so the version a phone will actually
// install is not readable with a regex on a text file. This parses the AXML chunks just far
// enough to answer the questions a release test asks: which package, which versionName, and
// which versionCode did the artifact on disk really declare.
//
//   import {apkManifestFacts} from './android-axml.mjs';
//   apkManifestFacts(bytes) // {package, versionName, versionCode}
//
// It is deliberately small and dependency free: node:test reads it directly.
import {unzipSync} from 'fflate';

const RES_XML_TYPE = 0x0003;
const RES_STRING_POOL_TYPE = 0x0001;
const RES_XML_START_ELEMENT_TYPE = 0x0102;
const TYPE_STRING = 0x03;
const TYPE_INT_DEC = 0x10;
const TYPE_INT_HEX = 0x11;

function readStringPool(buf, start) {
  const stringCount = buf.readUInt32LE(start + 8);
  const flags = buf.readUInt32LE(start + 16);
  const stringsStart = buf.readUInt32LE(start + 20);
  const utf8 = (flags & 0x1) !== 0;
  const offsets = [];
  for (let i = 0; i < stringCount; i++) offsets.push(buf.readUInt32LE(start + 28 + i * 4));
  const pool = [];
  for (const offset of offsets) {
    let p = start + stringsStart + offset;
    if (utf8) {
      // utf16 length then utf8 length, each 1 or 2 bytes
      p += (buf[p] & 0x80) ? 2 : 1;
      const len = (buf[p] & 0x80) ? ((buf[p] & 0x7f) << 8) | buf[p + 1] : buf[p];
      p += (buf[p] & 0x80) ? 2 : 1;
      pool.push(buf.toString('utf8', p, p + len));
    } else {
      let len = buf.readUInt16LE(p);
      p += 2;
      if (len & 0x8000) {
        len = ((len & 0x7fff) << 16) | buf.readUInt16LE(p);
        p += 2;
      }
      pool.push(buf.toString('utf16le', p, p + len * 2));
    }
  }
  return pool;
}

export function apkManifestFacts(apkBytes) {
  const files = unzipSync(apkBytes);
  const entry = files['AndroidManifest.xml'];
  if (!entry) throw new Error('the APK has no AndroidManifest.xml: it is not a valid APK');
  const manifest = Buffer.from(entry);
  if (manifest.readUInt16LE(0) !== RES_XML_TYPE) throw new Error('the APK manifest is not compiled binary XML');

  let strings = [];
  let offset = manifest.readUInt16LE(2);
  const end = manifest.length;
  while (offset + 8 <= end) {
    const type = manifest.readUInt16LE(offset);
    const headerSize = manifest.readUInt16LE(offset + 2);
    const size = manifest.readUInt32LE(offset + 4);
    if (size < 8) break;
    if (type === RES_STRING_POOL_TYPE) strings = readStringPool(manifest, offset);
    if (type === RES_XML_START_ELEMENT_TYPE) {
      const nameIndex = manifest.readUInt32LE(offset + headerSize + 4);
      const name = strings[nameIndex];
      if (name === 'manifest') {
        const attributeStart = manifest.readUInt16LE(offset + headerSize + 8);
        const attributeSize = manifest.readUInt16LE(offset + headerSize + 10);
        const attributeCount = manifest.readUInt16LE(offset + headerSize + 12);
        const facts = {package: null, versionName: null, versionCode: null};
        for (let i = 0; i < attributeCount; i++) {
          const at = offset + headerSize + attributeStart + i * attributeSize;
          const attrName = strings[manifest.readUInt32LE(at + 4)];
          const rawValue = manifest.readUInt32LE(at + 8);
          const dataType = manifest.readUInt8(at + 15);
          const data = manifest.readUInt32LE(at + 16);
          const value = dataType === TYPE_STRING ? strings[rawValue >= 0 ? rawValue : data] : dataType === TYPE_INT_DEC || dataType === TYPE_INT_HEX ? data : null;
          if (attrName === 'package') facts.package = value;
          if (attrName === 'versionName') facts.versionName = value;
          if (attrName === 'versionCode') facts.versionCode = Number(value);
        }
        return facts;
      }
    }
    offset += size;
  }
  throw new Error('the APK manifest has no <manifest> element');
}

/** The package, versionName and versionCode a module's source manifest declares. */
export function sourceManifestFacts(xml) {
  const packageName = /package="([^"]+)"/.exec(xml)?.[1] ?? null;
  const versionName = /android:versionName="([^"]+)"/.exec(xml)?.[1] ?? null;
  const versionCode = /android:versionCode="(\d+)"/.exec(xml)?.[1];
  return {package: packageName, versionName, versionCode: versionCode ? Number(versionCode) : null};
}
