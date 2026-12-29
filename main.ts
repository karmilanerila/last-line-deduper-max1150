// Last-Line Deduper — fastest Node dedup keeping each line's last occurrence.
// One backward byte scan: the hash of a line is accumulated while walking
// from its end to its start, so no line is ever scanned twice for hashing.
// Lines of 1-2 bytes use direct tables; longer lines use a custom
// open-addressing table keyed by a 32-bit hash with exact byte comparison
// on every hash hit, so hash collisions can never merge distinct lines.
// Kept ranges are recorded and copied out once at the end.
import * as fs from 'node:fs';

const inputName = fs.readdirSync('/input').find((f) => f.endsWith('.in')) as string;
const id = inputName.slice(0, -3);
const buf = fs.readFileSync('/input/' + inputName);
const n = buf.length;

if (n === 0) {
  fs.writeFileSync('/output/' + id + '.out', buf);
} else {
  const seen1 = new Uint8Array(256);
  const seen2 = new Uint8Array(65536);

  // Estimate the line count from a sample to size the table once.
  const sampleLen = Math.min(n, 65536);
  let lf = 0;
  let si = -1;
  while ((si = buf.indexOf(10, si + 1)) !== -1 && si < sampleLen) lf++;
  const est = lf > 0 ? (lf * n) / sampleLen : n / 8;
  // Smallest power of two above 1.15x the estimate keeps the table
  // cache-resident; the grow path below covers a bad sample.
  let cap = 1024;
  while (cap < est * 1.15 && cap < (1 << 23)) cap <<= 1;
  let mask = cap - 1;
  let tHash = new Uint32Array(cap);
  let tPos = new Uint32Array(cap); // start+1 of the stored line, 0 = empty
  let count = 0;

  let keptArr = new Int32Array(Math.max(2048, (est | 0) * 2));
  let kept = 0;
  let outLen = 0;
  let end = n - 1; // index of the LF ending the current line
  let h = 0x811c9dc5 | 0;

  for (let i = n - 2; i >= -1; i--) {
    if (i === -1 || buf[i] === 10) {
      const start = i + 1;
      const len = end - start;
      let keep = false;
      if (len === 1) {
        const b = buf[start];
        if (!seen1[b]) { seen1[b] = 1; keep = true; }
      } else if (len === 2) {
        const k = buf[start] | (buf[start + 1] << 8);
        if (!seen2[k]) { seen2[k] = 1; keep = true; }
      } else if (len >= 3) {
        let hh = h ^ len;
        hh ^= hh >>> 16;
        const hu = hh >>> 0;
        let slot = hu & mask;
        for (;;) {
          const p = tPos[slot];
          if (p === 0) {
            tHash[slot] = hu;
            tPos[slot] = start + 1;
            count++;
            keep = true;
            break;
          }
          if (tHash[slot] === hu) {
            const d = p - 1;
            let eq = true;
            for (let j = 0; j < len; j++) {
              if (buf[start + j] !== buf[d + j]) { eq = false; break; }
            }
            // Same length is proven by the LF right after the stored line.
            if (eq && buf[d + len] === 10) break;
          }
          slot = (slot + 1) & mask;
        }
      }
      if (keep) {
        if (kept * 2 === keptArr.length) {
          const na = new Int32Array(keptArr.length * 2);
          na.set(keptArr);
          keptArr = na;
        }
        keptArr[kept * 2] = start;
        keptArr[kept * 2 + 1] = len;
        kept++;
        outLen += len + 1;
        if (count > cap * 0.7 && cap < (1 << 24)) {
          const ncap = cap << 1;
          const nmask = ncap - 1;
          const nHash = new Uint32Array(ncap);
          const nPos = new Uint32Array(ncap);
          for (let j = 0; j < cap; j++) {
            if (tPos[j] === 0) continue;
            let s = tHash[j] & nmask;
            while (nPos[s] !== 0) s = (s + 1) & nmask;
            nHash[s] = tHash[j];
            nPos[s] = tPos[j];
          }
          cap = ncap;
          mask = nmask;
          tHash = nHash;
          tPos = nPos;
        }
      }
      end = i;
      h = 0x811c9dc5 | 0;
    } else {
      h = Math.imul(h ^ buf[i], 0x01000193);
    }
  }

  const out = Buffer.allocUnsafe(outLen);
  let w = 0;
  for (let k = kept - 1; k >= 0; k--) {
    const s = keptArr[k * 2];
    const len = keptArr[k * 2 + 1];
    for (let j = 0; j < len; j++) out[w++] = buf[s + j];
    out[w++] = 10;
  }
  fs.writeFileSync('/output/' + id + '.out', out);
}
