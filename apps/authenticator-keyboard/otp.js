// RFC 4226 dynamic truncation. The framework supplies the HMAC digest;
// setup keys never enter the WebView.
export function codeFromDigest(hex, digits) {
  if ((digits !== 6 && digits !== 8) || !/^(?:[0-9a-f]{2}){20,}$/i.test(hex))
    throw Error('Invalid authenticator digest');
  const offset = parseInt(hex.slice(-2), 16) & 15;
  const part = hex.slice(offset * 2, offset * 2 + 8);
  if (part.length !== 8) throw Error('Invalid authenticator digest');
  const value = (parseInt(part, 16) & 0x7fffffff) % (digits === 6 ? 1000000 : 100000000);
  return String(value).padStart(digits, '0');
}
