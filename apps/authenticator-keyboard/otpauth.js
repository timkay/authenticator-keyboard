// Parse the standard setup URI independently of the platform and vault.
export function parseOtpAuth(value) {
  const match = /^otpauth:\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(value);
  if (!match) throw Error('Not an authenticator QR code');
  const decodeQuery = text => decodeURIComponent(text.replace(/\+/g, ' '));
  const type = match[1].toLowerCase();
  let label = decodeURIComponent(match[2].replace(/^\//, ''));
  const parameters = new Map();
  for (const item of (match[3] || '').split('&')) {
    if (!item) continue;
    const separator = item.indexOf('=');
    const key = decodeQuery(separator < 0 ? item : item.slice(0, separator));
    if (!parameters.has(key)) parameters.set(key, decodeQuery(separator < 0 ? '' : item.slice(separator + 1)));
  }
  const issuer = parameters.get('issuer');
  if (issuer && label && !label.includes(':')) label = issuer + ': ' + label;
  if (!parameters.has('secret')) throw Error('QR code has no setup key');
  if (type === 'hotp' && !parameters.has('counter')) throw Error('Counter is missing');
  function integer(name, fallback, max) {
    const text = parameters.get(name);
    if (text === undefined) return fallback;
    if (!/^\d+$/.test(text)) throw Error('Invalid ' + name);
    const number = BigInt(text);
    if (number > max) throw Error('Invalid ' + name);
    return number;
  }
  return {
    label, type, secret: parameters.get('secret'), algorithm: parameters.get('algorithm') ?? 'SHA1',
    digits: Number(integer('digits', 6n, 2147483647n)),
    period: Number(integer('period', 30n, 2147483647n)),
    counter: integer('counter', 0n, 9223372036854775807n),
  };
}
