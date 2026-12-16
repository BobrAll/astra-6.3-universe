import { readFileSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
const src = readFileSync(process.argv[2])
const tags = {},
  base = src.readUInt32LE(4)
for (let i = 0; i < src.readUInt16LE(base); i++) {
  const off = base + 2 + i * 12
  tags[src.readUInt16LE(off)] = src.readUInt32LE(off + 8)
}
const w = tags[256],
  h = tags[257]
if (w !== 5760 || h !== 2880 || tags[259] !== 1 || tags[258] !== 16 || tags[278] !== 1)
  throw Error('Use ldem_16_uint.tif from the NASA CGI Moon Kit')
const samples = Buffer.alloc(h * (w + 1))
for (let y = 0; y < h; y++) {
  const begin = src.readUInt32LE(tags[273] + 4 * y)
  const dst = y * (w + 1)
  samples[dst] = 1
  let prev = 0
  for (let x = 0; x < w; x++) {
    const heightKm = src.readUInt16LE(begin + x * 2) / 2000 - 10
    const v = Math.max(0, Math.min(255, Math.round(((heightKm + 10) * 255) / 21)))
    samples[dst + x + 1] = v - prev
    prev = v
  }
}
function chunk(type, data) {
  const b = Buffer.alloc(data.length + 12)
  b.writeUInt32BE(data.length)
  b.write(type, 4)
  data.copy(b, 8)
  let crc = -1
  for (const x of b.subarray(4, -4)) {
    crc ^= x
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  b.writeUInt32BE(~crc >>> 0, b.length - 4)
  return b
}
const header = Buffer.alloc(13)
header.writeUInt32BE(w)
header.writeUInt32BE(h, 4)
header[8] = 8
writeFileSync(
  'public/textures/lola.png',
  Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(samples)),
    chunk('IEND', Buffer.alloc(0)),
  ]),
)
