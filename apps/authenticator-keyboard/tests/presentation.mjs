import assert from 'node:assert/strict';
import {Presentation} from '../presentation.js';

const p = new Presentation();
const state = {pending:true, returnAfterSend:true, received:1000n, now:1000n,
  focused:true, permitted:true, busy:false};
p.sizeWindow(state);
p.setAuthenticator(true);
assert.equal(p.mode, 1);
p.poll({...state, now:1699n});
assert.equal(p.mode, 1);
p.poll({...state, now:1700n});
assert.equal(p.mode, 3);
p.poll({...state, pending:false, focused:false, busy:false, now:1800n});
p.poll({...state, pending:false, focused:true, busy:false, now:1900n});
assert.equal(p.share, false);
assert.equal(p.mode, 0);
p.setAuthenticator(true);
assert.equal(p.mode, 2);
p.setAuthenticator(false);
assert.equal(p.mode, 0);
console.log('Share presentation timing passed');
