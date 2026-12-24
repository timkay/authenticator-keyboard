import {mostRecentFirst} from './account-policy.js';
import {codeFromDigest} from './otp.js';

function counterFor(account, seconds) {
  return account.type === 'totp' ? BigInt(Math.floor(seconds / account.period)) : BigInt(account.counter);
}

// Secrets stay in the engine; only these fields are sent to the WebView.
export function displayAccounts(accounts, seconds, digest) {
  return [...accounts].sort((a, b) => Number(b.favorite === true) - Number(a.favorite === true)).map(account => ({
    id:account.id, label:account.label, favorite:account.favorite === true,
    code:codeFromDigest(digest(account, counterFor(account, seconds)), account.digits),
    remaining:account.type === 'totp' ? account.period - seconds % account.period : null,
    period:account.period,
  }));
}

export function setFavorite(accounts, id, favorite) {
  if (!accounts.some(account => account.id === id)) throw Error('Account not found');
  return accounts.map(account => account.id === id ? {...account, favorite} : account);
}

// The caller atomically saves the returned list before using the returned code.
export function useAccount(accounts, id, seconds, digest) {
  const order = mostRecentFirst(accounts.map(account => account.id), id);
  const byId = new Map(accounts.map(account => [account.id, account]));
  if (byId.size !== accounts.length) throw Error('Duplicate account ID');
  const item = byId.get(id), counter = counterFor(item, seconds);
  if (item.type === 'hotp' && counter >= 9223372036854775807n) throw Error('Code counter exhausted');
  const code = codeFromDigest(digest(item, counter), item.digits);
  const updated = order.map(current => current === id && item.type === 'hotp'
    ? {...item, counter:(counter + 1n).toString()} : byId.get(current));
  return {accounts:updated, code};
}
