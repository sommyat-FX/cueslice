/* Write a small ZIP of text files with UTF-8 names and no compression. */
'use strict';

function zipTextFiles(entries) {
  const encoder = new TextEncoder();
  const table = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });
  const data = [];
  const directory = [];
  let offset = 0;
  let dirSize = 0;
  if (!entries.length || entries.length >= 65535) throw new Error('Invalid file count.');
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const body = encoder.encode(entry.text);
    if (name.length > 65535 || /[\\/\0]/.test(entry.name)) throw new Error('Invalid ZIP filename.');
    let crc = 0xffffffff;
    for (const byte of body) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
    const fields = new DataView(new ArrayBuffer(26));
    fields.setUint16(0, 20, true);
    fields.setUint16(2, 0x0800, true);
    fields.setUint16(8, 33, true); // DOS date 1980-01-01.
    fields.setUint32(10, ~crc, true);
    fields.setUint32(14, body.length, true);
    fields.setUint32(18, body.length, true);
    fields.setUint16(22, name.length, true);
    const local = new Uint8Array(30);
    local.set([80, 75, 3, 4]);
    local.set(new Uint8Array(fields.buffer), 4);
    const central = new Uint8Array(46);
    central.set([80, 75, 1, 2, 20, 0]);
    central.set(local.subarray(4), 6);
    new DataView(central.buffer).setUint32(42, offset, true);
    data.push(local, name, body);
    directory.push(central, name);
    dirSize += central.length + name.length;
    offset += local.length + name.length + body.length;
    if (offset + dirSize >= 0xffffffff) throw new Error('ZIP exceeds 4 GiB.');
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, dirSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...data, ...directory, end], { type: 'application/zip' });
}
if (typeof module !== 'undefined') module.exports = zipTextFiles;
