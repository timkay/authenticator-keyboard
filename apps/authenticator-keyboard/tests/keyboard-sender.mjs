import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

let sends = [], waits = [], failure = -1;
const generation = {value:7}, closed = {value:false}, busy = {value:true};
globalThis.mockSenderJava = {
  type(name) {
    return {
      method: method => name.includes('/atomic/') ? object => object.value :
        (_hid, _host, reportId, data) => {
          assert.equal(reportId, 0);
          sends.push([...data]);
          return sends.length !== failure;
        },
      staticMethod: () => duration => { waits.push(duration); },
    };
  },
  array: (_type, values) => values,
  release() {},
};
const source = (await readFile(new URL('../../../js/nicotine/secure-input/android/keyboard-sender.js', import.meta.url), 'utf8'))
  .replace("import {Java} from '../../../jni/java.js';", 'const Java = globalThis.mockSenderJava;');
const {default: send} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const input = {reports:[0,4,2,5], generation:7, enter:true};
assert.equal(send(input, [generation, busy, closed, {}, {}]), 'sent');
assert.deepEqual(sends, [[0,0,4,0,0,0,0,0], [0,0,0,0,0,0,0,0],
  [2,0,5,0,0,0,0,0], [0,0,0,0,0,0,0,0], [0,0,40,0,0,0,0,0], [0,0,0,0,0,0,0,0]]);
assert.deepEqual(waits, [10n,15n,10n,15n,10n,15n]);
assert.deepEqual(input.reports, [0,0,0,0]);
sends = []; waits = []; failure = 2;
assert.equal(send({reports:[0,4], generation:7, enter:false}, [generation, busy, closed, {}, {}]), 'release-failed');
assert.deepEqual(waits, [10n]);
sends = []; generation.value++;
assert.equal(send({reports:[0,4], generation:7, enter:false}, [generation, busy, closed, {}, {}]), 'cancelled');
assert.equal(sends.length, 0);
delete globalThis.mockSenderJava;
console.log('Keyboard worker reports and timing passed');
