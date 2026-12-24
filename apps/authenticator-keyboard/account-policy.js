// Account names are shared app behavior; device services persist the result.
export function accountName(value) {
  const name = value.trim();
  if (!name) throw Error('Enter a code name');
  return name;
}

// Decode once for validation and eventual cross-platform duplicate detection.
export function setupKeyBytes(value) {
  const secret = value.toUpperCase().replace(/[ -]/g, '').replace(/=+$/, '');
  if (!secret) throw Error('Enter a setup key');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = [];
  let buffer = 0, bits = 0;
  for (const character of secret) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw Error('Setup key must contain letters A–Z and digits 2–7');
    buffer = (buffer << 5) | digit;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >> bits) & 255); }
  }
  if (!bytes.length || (bits && (buffer & ((1 << bits) - 1)))) throw Error('Invalid setup key');
  return bytes;
}

// Keep counters as BigInt: HOTP permits values beyond JavaScript's exact
// Number range. The Android vault remains the final atomic storage boundary.
export function validateAccount(value) {
  const label = accountName(value.label);
  if (value.type !== 'totp' && value.type !== 'hotp') throw Error('Unsupported code type');
  const algorithm = value.algorithm.toUpperCase();
  if (!['SHA1', 'SHA256', 'SHA512'].includes(algorithm)) throw Error('Unsupported code algorithm');
  if (value.digits !== 6 && value.digits !== 8) throw Error('Only 6- and 8-digit codes are supported');
  if (!Number.isInteger(value.period) || value.period < 1 || value.period > 3600) throw Error('Invalid code timing');
  if (typeof value.counter === 'number' && !Number.isSafeInteger(value.counter) ||
      typeof value.counter === 'string' && !/^\d+$/.test(value.counter) ||
      !['bigint', 'number', 'string'].includes(typeof value.counter)) throw Error('Invalid code timing');
  let counter;
  try { counter = BigInt(value.counter); } catch (_) { throw Error('Invalid code timing'); }
  if (counter < 0n || counter > 9223372036854775807n) throw Error('Invalid code timing');
  const decodedKey = setupKeyBytes(value.secret);
  decodedKey.fill(0);
  return {...value, label, algorithm, counter};
}

// An export can repeat an account. Counter is deliberately excluded: it is
// state belonging to the same HOTP account, not a separate account identity.
export function uniqueAccounts(accounts) {
  const groups = new Map();
  const decodedKeys = [];
  const unique = [];
  try {
    for (const account of accounts) {
      const identity = JSON.stringify([account.label, account.type, account.algorithm,
        account.digits, account.period]);
      const key = setupKeyBytes(account.secret);
      decodedKeys.push(key);
      const group = groups.get(identity) || [];
      if (group.some(previous => previous.length === key.length &&
          previous.every((byte, index) => byte === key[index]))) continue;
      group.push(key);
      groups.set(identity, group);
      unique.push(account);
    }
    return unique;
  } finally {
    for (const key of decodedKeys) key.fill(0);
  }
}

// Existing records retain their IDs and counters when the backup repeats them.
export function mergeBackup(existing, backup, newId) {
  if (!backup || backup.version !== 1 || !Array.isArray(backup.accounts))
    throw Error('Invalid backup accounts');
  const incoming = backup.accounts.map(entry => {
    const account = validateAccount(entry);
    return {label:account.label, secret:account.secret, type:account.type,
      algorithm:account.algorithm, digits:account.digits, period:account.period,
      counter:account.counter.toString(), favorite:account.favorite === true};
  });
  const old = new Set(existing);
  const combined = uniqueAccounts([...existing, ...incoming]);
  const additions = combined.filter(account => !old.has(account))
    .map(account => ({...account, id:newId()}));
  return [...additions, ...existing];
}

// Return all account IDs in their new order without changing the input list.
export function mostRecentFirst(ids, selected) {
  if (!ids.includes(selected)) throw Error('Account not found');
  return [selected, ...ids.filter(id => id !== selected)];
}
