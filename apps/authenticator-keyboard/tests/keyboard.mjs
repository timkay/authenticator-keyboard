import assert from 'node:assert/strict';
import {keyboardReports, orderedComputers, computerDevices} from '../keyboard.js';

const devices = [{name:'Zulu', address:'z'}, {name:'alpha', address:'a'}, {name:'Bravo', address:'b'}];
assert.deepEqual(orderedComputers(devices, 'z'), ['z', 'a', 'b']);
assert.deepEqual(orderedComputers(devices, ''), ['a', 'b', 'z']);
assert.deepEqual(devices.map(device => device.address), ['z', 'a', 'b']);
assert.deepEqual(computerDevices([{address:'pc',majorClass:0x100},{address:'mouse',majorClass:0x500},
  {address:'unknown',majorClass:null},{address:'other',majorClass:0x1f00}]).map(device => device.address), ['pc','other','unknown']);
assert.deepEqual(computerDevices([{address:'unknown',majorClass:null},{address:'pc',majorClass:0x100},
  {address:'mouse',majorClass:0x500}]).map(device => device.address), ['pc','unknown']);

assert.deepEqual(keyboardReports('aAzZ 019!()'), [0,4, 2,4, 0,29, 2,29, 0,44, 0,39, 0,30, 0,38, 2,30, 2,38, 2,39]);
assert.deepEqual(keyboardReports('-_=[]{}\\|;:\'"`~,<.>/?'), [
  0,45, 2,45, 0,46, 0,47, 0,48, 2,47, 2,48, 0,49, 2,49,
  0,51, 2,51, 0,52, 2,52, 0,53, 2,53, 0,54, 2,54, 0,55, 2,55, 0,56, 2,56,
]);
for (let character = 32; character <= 126; character++) assert.equal(keyboardReports(String.fromCharCode(character)).length, 2);
for (let index = 0; index < 26; index++) {
  assert.deepEqual(keyboardReports(String.fromCharCode(97 + index)), [0, 4 + index]);
  assert.deepEqual(keyboardReports(String.fromCharCode(65 + index)), [2, 4 + index]);
}
for (let index = 0; index < 10; index++) {
  const usage = index === 9 ? 39 : 30 + index;
  assert.deepEqual(keyboardReports('1234567890'[index]), [0, usage]);
  assert.deepEqual(keyboardReports('!@#$%^&*()'[index]), [2, usage]);
}
assert.throws(() => keyboardReports(''), /1 and 4096/);
assert.throws(() => keyboardReports('é'), /printable English/);
assert.throws(() => keyboardReports('x'.repeat(4097)), /1 and 4096/);
console.log('US keyboard report mapping passed');
