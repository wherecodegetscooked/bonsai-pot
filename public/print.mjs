// Check the parts separately, with their flat base on the bed.
export function bedFit([x, y, z], [width, length, height]) {
  if (z > height + 1e-6) return 'too tall';
  if (x <= width + 1e-6 && y <= length + 1e-6) return 'fits';
  if (y <= width + 1e-6 && x <= length + 1e-6) return 'fits turned 90°';
  return 'too large for bed';
}

// Integrate the cavity from the floor to the rim. The inner surface of
// each ceramic wall section is linear between its two sampled profiles.
export function soilLitres(config) {
  const { shape, diameter, wall, height, base, taper = 0, curve = 0, corner = 0 } = config;
  const ceramic = config.taper !== undefined;
  const top = ceramic ? height - config.rim : height;
  function crossSection(z) {
    const t = Math.min(1, z / top);
    const inset = wall + taper * (1 - t) * (1 - curve / 100 * t);
    const w = (shape === 'round' ? diameter : config.width) - 2 * inset;
    const l = (shape === 'round' ? diameter : config.length) - 2 * inset;
    const r = shape === 'round' ? w / 2 : Math.max(0, Math.min(corner - wall, Math.min(w, l) / 2 - 0.01));
    return [w, l, r];
  }
  const levels = [base];
  if (ceramic) {
    for (let i = 1; i <= 12; i++) if (top * i / 12 > base) levels.push(top * i / 12);
  }
  levels.push(height);
  let volume = 0;
  for (let i = 1; i < levels.length; i++) {
    const [a, b, r] = crossSection(levels[i - 1]);
    const [c, d, s] = crossSection(levels[i]);
    const rectangle = (2 * a * b + a * d + b * c + 2 * c * d) / 6;
    const corners = (4 - Math.PI) * (r * r + r * s + s * s) / 3;
    volume += (rectangle - corners) * (levels[i] - levels[i - 1]);
  }
  return volume / 1e6;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

// Accept stored STL buffers and optional raw DEFLATE streams for large 3MF entries.
// CRC and uncompressed length always describe the original bytes.
export function zipFiles(files) {
  const entries = [];
  const directory = [];
  let offset = 0;
  let size = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const { name, data, compressed } of files) {
    const payload = compressed ?? data;
    const filename = new TextEncoder().encode(name);
    let crc = 0xffffffff;
    for (const byte of new Uint8Array(data)) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true);
    local.setUint16(8, compressed ? 8 : 0, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, ~crc, true);
    local.setUint32(18, payload.byteLength, true);
    local.setUint32(22, data.byteLength, true);
    local.setUint16(26, filename.length, true);
    entries.push(local.buffer, filename, payload);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6).set(new Uint8Array(local.buffer, 4));
    central.setUint32(42, offset, true);
    directory.push(central.buffer, filename);
    offset += local.byteLength + filename.length + payload.byteLength;
    size += central.byteLength + filename.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...entries, ...directory, end.buffer], { type: 'application/zip' });
}
