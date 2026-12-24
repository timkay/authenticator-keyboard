import {decodeStrictUTF8} from '../../js/utf8.js';

// Google Authenticator exports a small protobuf encoded as a base64 URI value.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(text) {
  const value = text.replace(/\s/g, '').replace(/=+$/, '');
  if (value.length % 4 === 1 || /[^A-Za-z0-9+/]/.test(value)) throw Error('Invalid authenticator export');
  const bytes = []; let bits = 0, buffer = 0;
  for (const character of value) {
    buffer = (buffer << 6) | alphabet.indexOf(character); bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >> bits) & 255); }
  }
  return bytes;
}
function base32(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let result = '', buffer = 0, bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte; bits += 8;
    while (bits >= 5) { bits -= 5; result += chars[(buffer >> bits) & 31]; }
  }
  if (bits) result += chars[(buffer << (5 - bits)) & 31];
  return result;
}
class Proto {
  constructor(bytes) { this.data = bytes; this.offset = 0; }
  number() {
    let value = 0n;
    for (let shift = 0n; shift < 64n; shift += 7n) {
      if (this.offset >= this.data.length) throw Error('Truncated authenticator export');
      const next = this.data[this.offset++];
      if (shift === 63n && (next & 0xfe)) throw Error('Invalid authenticator export');
      value |= BigInt(next & 127) << shift;
      if (!(next & 128)) return value;
    }
    throw Error('Invalid authenticator export');
  }
  bytes() {
    const size = this.number();
    if (size > BigInt(this.data.length - this.offset)) throw Error('Truncated authenticator export');
    const end = this.offset + Number(size), result = this.data.slice(this.offset, end);
    this.offset = end; return result;
  }
  skip(wire) {
    if (wire === 0) this.number();
    else if (wire === 2) this.bytes();
    else throw Error('Unsupported authenticator export format');
  }
}
function entry(bytes) {
  const input = new Proto(bytes);
  let secret = '', name = '', issuer = '', algorithm = 0, digits = 0, type = 0, counter = 0n;
  while (input.offset < input.data.length) {
    const tag = input.number(), field = Number(tag >> 3n), wire = Number(tag & 7n);
    if (wire === 2 && field === 1) secret = base32(input.bytes());
    else if (wire === 2 && field === 2) name = decodeStrictUTF8(input.bytes());
    else if (wire === 2 && field === 3) issuer = decodeStrictUTF8(input.bytes());
    else if (wire === 0 && field === 4) algorithm = Number(input.number());
    else if (wire === 0 && field === 5) digits = Number(input.number());
    else if (wire === 0 && field === 6) type = Number(input.number());
    else if (wire === 0 && field === 7) counter = input.number();
    else input.skip(wire);
  }
  if (algorithm < 1 || algorithm > 3 || digits < 1 || digits > 2 || type < 1 || type > 2 || counter > 9223372036854775807n)
    throw Error('Export contains an unsupported code type');
  if (issuer && !name.includes(':')) name = issuer + ': ' + name;
  return {label:name, secret, type:type === 1 ? 'hotp' : 'totp', algorithm:['','SHA1','SHA256','SHA512'][algorithm],
    digits:digits === 1 ? 6 : 8, period:30, counter:counter.toString()};
}
export function parseGoogleAuthenticatorExport(value) {
  const match = /^otpauth-migration:\/\/[^?#]*(?:\?([^#]*))?/i.exec(value);
  if (!match) throw Error('Not an authenticator export');
  let data;
  for (const part of (match[1] || '').split('&')) {
    const at = part.indexOf('=');
    if (decodeURIComponent(at < 0 ? part : part.slice(0, at)) === 'data') {
      // A literal plus and %2B both represent the Base64 digit 62 in this URI.
      data = decodeURIComponent(at < 0 ? '' : part.slice(at + 1));
      break;
    }
  }
  if (data === undefined) throw Error('Export QR code has no data');
  const input = new Proto(base64(data)), accounts = [];
  while (input.offset < input.data.length) {
    const tag = input.number(), field = Number(tag >> 3n), wire = Number(tag & 7n);
    if (field === 1 && wire === 2) accounts.push(entry(input.bytes()));
    else input.skip(wire);
  }
  if (!accounts.length) throw Error('No supported accounts found in this export');
  return accounts;
}
