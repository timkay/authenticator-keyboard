import {base64} from '../../js/base64.js';
import {encodeUTF8} from '../../js/utf8.js';
import {encodeQR} from '../../js/nicotine/secure-input/qr/index.js';
import {setupKeyBytes, validateAccount} from './account-policy.js';

// MigrationPayload and OtpParameters use only varints and length-delimited fields.
function number(out, value) {
  let n = BigInt(value);
  while (n >= 128n) {
    out.push(Number(n & 127n) | 128);
    n >>= 7n;
  }
  out.push(Number(n));
}

function field(out, tag, bytes) {
  out.push(tag);
  number(out, bytes.length);
  for (const byte of bytes) out.push(byte);
}

function parameter(record) {
  const a = validateAccount(record);
  if (a.type === 'totp' && a.period !== 30)
    throw Error('Only 30-second timed codes can be transferred. Use an encrypted backup for other intervals.');
  const bytes = [], key = setupKeyBytes(a.secret);
  try {
    field(bytes, 10, key);
    field(bytes, 18, encodeUTF8(a.label));
    const separator = a.label.indexOf(':');
    if (separator > 0) field(bytes, 26, encodeUTF8(a.label.slice(0, separator).trim()));
    bytes.push(32, ['','SHA1','SHA256','SHA512'].indexOf(a.algorithm),
      40, a.digits === 6 ? 1 : 2, 48, a.type === 'hotp' ? 1 : 2);
    if (a.type === 'hotp') { bytes.push(56); number(bytes, a.counter); }
    return bytes;
  } finally { key.fill(0); }
}

// Keep ordinary symbols small enough to scan from another phone. Never split
// an individual credential or silently discard an account that won't fit.
export function transferPages(accounts) {
  if (!accounts.length) throw Error('Select at least one account.');
  const pages = [];
  let size = 0, page = [];
  for (const account of accounts) {
    const bytes = parameter(account);
    const length = bytes.length + 3;
    bytes.fill(0);
    if (length > 960) throw Error('An account is too large for QR transfer. Use an encrypted backup.');
    if (page.length && (size + length > 320 || page.length === 10)) {
      pages.push(page);
      page = [];
      size = 0;
    }
    page.push(account);
    size += length;
  }
  pages.push(page);
  return pages;
}

export function transferQR(pages, index, batchId) {
  const bytes = [];
  try {
    for (const account of pages[index]) {
      const entry = parameter(account);
      field(bytes, 10, entry);
      entry.fill(0);
    }
    bytes.push(16, 1, 24);
    number(bytes, pages.length);
    bytes.push(32);
    number(bytes, index);
    bytes.push(40);
    number(bytes, batchId);
    const uri = 'otpauth-migration://offline?data=' + encodeURIComponent(base64(bytes));
    if (uri.length > 2300) throw Error('This account is too large for QR transfer.');
    // Only the current symbol crosses into the view. Never send a setup URI.
    return encodeQR(uri, 'raw', {border:4, textEncoder:encodeUTF8})
      .map(row => row.map(bit => bit ? '1' : '0').join(''));
  } finally { bytes.fill(0); }
}
