import assert from 'node:assert/strict';
import {displayAccounts, useAccount, setFavorite} from '../accounts.js';
const digest = (_account, counter) => {
  assert.equal(typeof counter, 'bigint');
  return '0000000000000000000000000000000000000000';
};
const accounts = [
  {id:'a', label:'One', type:'totp', period:30, digits:6, counter:'0'},
  {id:'b', label:'Two', type:'hotp', period:30, digits:6, counter:'9007199254740993'},
];
const displayed = displayAccounts(accounts, 61, digest);
assert.deepEqual(displayed, [
  {id:'a', label:'One', favorite:false, code:'000000', remaining:29, period:30},
  {id:'b', label:'Two', favorite:false, code:'000000', remaining:null, period:30},
]);
const result = useAccount(accounts, 'b', 61, digest);
assert.equal(result.code, '000000');
assert.deepEqual(result.accounts.map(account => account.id), ['b', 'a']);
assert.equal(result.accounts[0].counter, '9007199254740994');
assert.equal(accounts[1].counter, '9007199254740993');
const starred = setFavorite(accounts, 'b', true);
const used = useAccount(starred, 'a', 61, digest).accounts;
assert.deepEqual(displayAccounts(used, 61, digest).map(account => account.id), ['b', 'a'], 'Using a nonfavorite cannot move it above favorites');
const both = setFavorite(used, 'a', true);
assert.deepEqual(displayAccounts(both, 61, digest).map(account => account.id), ['a', 'b'], 'Favorites retain MRU order');
assert.deepEqual(displayAccounts(setFavorite(both, 'a', false), 61, digest).map(account => account.id), ['b', 'a']);
assert.equal(accounts[1].favorite, undefined, 'Toggling does not mutate the previous vault snapshot');
assert.throws(() => setFavorite(accounts, 'missing', true), /Account not found/);
assert.throws(() => useAccount(accounts, 'missing', 61, digest), /Account not found/);
assert.throws(() => useAccount([{...accounts[1], counter:'9223372036854775807'}], 'b', 61, digest), /counter exhausted/);
console.log('Account code and ordering passed');
