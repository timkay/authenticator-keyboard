const element = id => document.getElementById(id);
const send = message => window.webkit.messageHandlers.windowAction.postMessage(JSON.stringify(message));
let connected = false, devicesKey = '', selectedHost = '', hasAccounts = false, removingAccount = '', editingAccount = '';
let authUnlocked = false, pendingAdd = false, pendingImport = false, autoUnlockRequested = false;
let displayedAccounts = [], accountsBusy = false;
let backupMode = 'export', pendingBackup = '', backupSubmitted = false, vaultUnavailable = false, choosingBackup = false;
let setupMode = false, choiceContinues = false, accountCommitted = false, scannerChoice = false;
let searchFocusedInitially = false, touchStartY = null;
let accountErrorTimer;
function showAccountError(message) {
  const notice = element('account-error');
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(accountErrorTimer);
  accountErrorTimer = setTimeout(() => { notice.hidden = true; }, 4000);
}
function setSetupMode(active) {
  if (setupMode === active) return;
  setupMode = active;
  document.body.classList.toggle('setup-mode', active);
  document.body.classList.toggle('authenticator', hasAccounts || active);
  send({action:'setup-mode', value:active});
}
function closeMenu() { element('menu').hidden = true; element('menu-button').setAttribute('aria-expanded','false'); }
function clearSearch() {
  element('search').value = '';
  element('search').blur();
  renderAccounts(displayedAccounts, accountsBusy);
}
window.handleBack = () => {
  if (document.body.classList.contains('scanning')) { send({action:'scan-cancel'}); return; }
  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const dialog = dialogs[dialogs.length - 1];
  if (dialog) {
    const event = new Event('cancel', {cancelable: true});
    if (dialog.dispatchEvent(event)) dialog.close();
  } else if (!element('menu').hidden) {
    closeMenu();
  } else if (element('search').value || document.activeElement === element('search')) {
    clearSearch();
  } else {
    send({action:'quit'});
  }
};
element('menu-button').onclick = () => {
  const open = element('menu').hidden;
  element('menu').hidden = !open; element('menu-button').setAttribute('aria-expanded', String(open));
};
document.addEventListener('pointerdown', event => { if (!event.target.closest('#menu,#menu-button')) closeMenu(); });
for (const button of document.querySelectorAll('[data-dialog]')) button.onclick = () => {
  closeMenu(); element(button.dataset.dialog).showModal();
};
for (const button of document.querySelectorAll('[data-close]')) button.onclick = () => button.closest('dialog').close();
for (const dialog of document.querySelectorAll('dialog')) dialog.onclick = event => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
};
element('quit').onclick = () => send({action:'quit'});
element('open-controls').onclick = () => send({action:'controls'});
element('account-status').onclick = () => element('settings').showModal();
element('search').oninput = () => renderAccounts(displayedAccounts, accountsBusy);
element('clear-search').onclick = clearSearch;
document.addEventListener('touchstart', event => { touchStartY = event.touches[0]?.clientY ?? null; }, {passive:true});
document.addEventListener('touchmove', event => {
  if (touchStartY !== null && Math.abs(event.touches[0].clientY - touchStartY) > 8 && document.activeElement === element('search')) {
    element('search').blur();
    touchStartY = null;
  }
}, {passive:true});
document.addEventListener('wheel', () => { if (document.activeElement === element('search')) element('search').blur(); }, {passive:true});
element('connect').onclick = () => send({action:connected?'disconnect':'connect',address:element('devices').value});
element('devices').onchange = () => {
  if (element('devices').value === '__pair_new__') {
    element('devices').value = selectedHost || '';
    send({action:'pair'});
  } else send({action:'connect',address:element('devices').value});
};
element('enter').onchange = () => send({action:'enter',value:element('enter').checked});
element('test-send').onsubmit = event => { event.preventDefault(); if (!element('send').disabled) send({action:'send',text:element('text').value}); };
function addCode() {
  if (!hasAccounts) setSetupMode(true);
  accountCommitted = false;
  element('scan-error').textContent = ''; element('add').hidden = true; element('add-choice').showModal();
}
element('add-choice').addEventListener('close', () => {
  element('add').hidden = hasAccounts && !authUnlocked;
  if (choiceContinues) { choiceContinues = false; return; }
  if (!hasAccounts && !accountCommitted) setSetupMode(false);
});
element('add').onclick = () => {
  if (authUnlocked) addCode();
  else { pendingAdd = true; element('auth-error').textContent = ''; send({action:'unlock'}); }
};
element('unlock').onclick = () => { element('auth-error').textContent = ''; element('auth-error').hidden = true; send({action:'unlock'}); };
element('manual').onclick = () => { choiceContinues = true; element('add-choice').close(); element('add-error').textContent = ''; element('add-manual').showModal(); };
element('scan').onclick = () => {
  scannerChoice = true; choiceContinues = true; element('add-choice').close();
  send({action:'scan'});
};
window.scannerFinished = reopen => {
  if (reopen && scannerChoice && !element('add-choice').open) element('add-choice').showModal();
  scannerChoice = false;
};
element('scanner-close').onclick = () => send({action:'scan-cancel'});
element('scanner-torch').onclick = () => send({action:'scan-torch'});
element('import-image').onclick = () => {
  choiceContinues = true;
  element('add-choice').close();
  if (authUnlocked) send({action:'import-image'});
  else { pendingImport = true; send({action:'unlock'}); }
};
const transferList = element('transfer-list');
const qrDialog = element('qr-dialog');
let transferTimer;
function updateSelection() {
  const count = transferList.querySelectorAll(':checked').length;
  element('transfer-all').textContent = count === transferList.childElementCount ? 'Clear selection' : 'Select all';
  element('transfer-all').disabled = !transferList.childElementCount;
  element('transfer-start').disabled = !count;
  element('transfer-start').textContent = count ? 'Show QR codes (' + count + ')' : 'Show QR codes';
}
element('export-qr').onclick = () => {
  closeMenu();
  if (!authUnlocked || !displayedAccounts.length) return;
  transferList.replaceChildren();
  element('transfer-note').hidden = true;
  for (const account of displayedAccounts) {
    if (account.remaining != null && account.period !== 30) {
      element('transfer-note').hidden = false;
      continue;
    }
    const label = document.createElement('label');
    label.className = 'check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = account.id;
    box.onchange = updateSelection;
    label.append(box, account.label);
    transferList.append(label);
  }
  updateSelection();
  element('transfer-dialog').showModal();
};
element('transfer-all').onclick = () => {
  const select = !!transferList.querySelector(':not(:checked)[type=checkbox]');
  for (const box of transferList.querySelectorAll('input')) box.checked = select;
  updateSelection();
};
element('transfer-start').onclick = () => {
  const ids = [...transferList.querySelectorAll(':checked')].map(box => box.value);
  element('transfer-dialog').close();
  send({action:'export-qr', ids});
};
element('transfer-dialog').onclose = () => transferList.replaceChildren();
window.clearTransfer = () => {
  clearTimeout(transferTimer);
  element('transfer-code').width = 0;
  if (qrDialog.open) qrDialog.close();
};
qrDialog.onclose = () => {
  window.clearTransfer();
  send({action:'cancel-transfer'});
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) window.clearTransfer();
});
window.showTransfer = ({rows, index, total}) => {
  if (!authUnlocked || document.hidden) { send({action:'cancel-transfer'}); return; }
  const canvas = element('transfer-code');
  const scale = 8;
  canvas.width = canvas.height = rows.length * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'black';
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < rows.length; x++)
      if (rows[y][x] === '1') ctx.fillRect(x * scale, y * scale, scale, scale);
  element('qr-title').textContent = total === 1 ? 'Scan to transfer' : 'Scan code ' + (index + 1) + ' of ' + total;
  element('qr-prev').hidden = index === 0;
  element('qr-next').hidden = index + 1 === total;
  element('qr-prev').onclick = () => send({action:'transfer-page', index:index - 1});
  element('qr-next').onclick = () => send({action:'transfer-page', index:index + 1});
  if (!qrDialog.open) {
    qrDialog.showModal();
    transferTimer = setTimeout(window.clearTransfer, 120000);
  }
  qrDialog.scrollTop = 0;
};
function openBackup(mode, filename = '') {
  closeMenu();
  if (!authUnlocked) { pendingBackup = mode; send({action:'unlock'}); return; }
  if (mode === 'restore' && !filename) { choosingBackup = true; send({action:'choose-backup'}); return; }
  backupMode = mode;
  backupSubmitted = false;
  const exporting = mode === 'export';
  element('backup-form').reset();
  element('backup-title').textContent = exporting ? 'Back up codes' : 'Restore backup';
  element('backup-help').textContent = exporting
    ? 'Save a password-encrypted backup. Use a strong, unique password of at least 12 characters and keep it safe: it cannot be recovered.'
    : vaultUnavailable
      ? 'The saved vault cannot be opened. Restore the accounts contained in an encrypted Authenticator Keyboard backup.'
      : `Restore ${filename}. Existing accounts are kept and matching codes are merged.`;
  element('backup-password').minLength = exporting ? 12 : 1;
  element('backup-confirm-field').hidden = !exporting;
  element('backup-confirm').required = exporting;
  element('backup-submit').textContent = exporting ? 'Save backup…' : 'Restore';
  element('backup-submit').disabled = false;
  element('backup-message').textContent = '';
  element('backup-dialog').showModal();
}
element('export-backup').onclick = () => openBackup('export');
element('restore-backup').onclick = () => {
  choiceContinues = true;
  element('add-choice').close();
  openBackup('restore');
};
element('backup-form').onsubmit = event => {
  event.preventDefault();
  const password = element('backup-password').value;
  if (backupMode === 'export' && password !== element('backup-confirm').value) {
    element('backup-message').textContent = 'The passwords do not match.';
    element('backup-message').classList.add('error');
    return;
  }
  backupSubmitted = true;
  element('backup-submit').disabled = true;
  element('backup-message').classList.remove('error');
  element('backup-message').textContent = backupMode === 'export' ? 'Encrypting backup…' : 'Restoring backup…';
  send({action:'backup', mode:backupMode, password});
  element('backup-password').value = '';
  element('backup-confirm').value = '';
};
element('backup-dialog').addEventListener('close', () => {
  element('backup-form').reset();
  backupSubmitted = false;
  send({action:'cancel-backup'});
});
element('add-manual').addEventListener('close', () => {
  element('add-form').reset();
  if (!hasAccounts && !accountCommitted) setSetupMode(false);
});
element('add-form').onsubmit = event => {
  event.preventDefault(); element('add-error').textContent = '';
  send({action:'add-account',label:element('account-name').value,secret:element('account-secret').value,type:element('account-type').value});
};
element('remove-confirm').onclick = () => {
  if (removingAccount) send({action:'remove-account',id:removingAccount});
  element('remove-dialog').close();
};
element('edit-form').onsubmit = event => {
  event.preventDefault();
  element('edit-error').textContent = '';
  if (editingAccount) send({action:'rename-account', id:editingAccount, label:element('edit-name').value});
};
window.actionResult = result => {
  if (result.error && ['export-qr','transfer-page'].includes(result.action)) {
    window.clearTransfer();
    showAccountError(result.error);
    return;
  }
  if (result.action === 'scan' && result.error) window.scannerFinished(true);
  if (result.action === 'backup') {
    if (result.error) {
      element('backup-message').textContent = result.error;
      element('backup-message').classList.add('error');
      element('backup-submit').disabled = false;
    }
  } else if (result.action === 'add-account') {
    if (result.error) element('add-error').textContent = result.error;
    else { accountCommitted = true; element('add-form').reset(); element('add-manual').close(); }
  } else if (result.action === 'rename-account') {
    if (result.error) element('edit-error').textContent = result.error;
    else element('edit-dialog').close();
  } else if (result.error && ['use-account','remove-account','favorite-account'].includes(result.action)) {
    showAccountError(result.error);
  } else if (result.error) element('scan-error').textContent = result.error;
  else if (result.action === 'add-uri' && element('add-choice').open) { accountCommitted = true; element('add-choice').close(); }
};
function installSwipe(row, button) {
  const reveal = 76;
  let startX, startY, startOffset = 0, offset = 0, dragging = false, suppressClick = false, longPress;
  const edit = row.querySelector('.edit'), remove = row.querySelector('.remove');
  function move(value, animate = true) {
    offset = value;
    row.classList.toggle('dragging', !animate);
    edit.hidden = value <= 0;
    remove.hidden = value >= 0;
    row.querySelector('.account-face').style.transform = `translateX(${value}px)`;
  }
  function editAccount() {
    editingAccount = row.dataset.id;
    element('edit-name').value = row.querySelector('.account-label').textContent;
    element('edit-error').textContent = '';
    move(0);
    element('edit-dialog').showModal();
  }
  function removeAccount() {
    removingAccount = row.dataset.id;
    element('remove-description').textContent = 'Remove ' + row.querySelector('.account-label').textContent + '?';
    move(0);
    element('remove-dialog').showModal();
  }
  edit.onclick = editAccount;
  remove.onclick = removeAccount;
  row.addEventListener('pointerdown', event => {
    if (event.target.closest('.account-action,.account-favorite')) return;
    startX = event.clientX; startY = event.clientY; startOffset = offset; dragging = false;
    clearTimeout(longPress);
    if (document.body.classList.contains('authenticator-only')) return;
    longPress = setTimeout(() => {
      if (startX === undefined || dragging || offset) return;
      suppressClick = true;
      if (connected && !accountsBusy) send({action:'use-account', id:row.dataset.id});
      else showAccountError('Connect a computer to type the code.');
    }, 550);
  });
  row.addEventListener('pointermove', event => {
    if (startX === undefined) return;
    const dx = event.clientX - startX, dy = event.clientY - startY;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(longPress);
    if (!dragging && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      dragging = true;
      row.setPointerCapture(event.pointerId);
    }
    if (dragging) move(Math.max(-row.clientWidth, Math.min(row.clientWidth, startOffset + dx)), false);
  });
  function finish(event) {
    clearTimeout(longPress);
    if (startX === undefined) return;
    startX = undefined;
    if (!dragging) return;
    suppressClick = true;
    const distance = offset;
    if (event.type !== 'pointercancel' && Math.abs(distance) >= row.clientWidth * 0.45) {
      if (distance < 0) removeAccount(); else editAccount();
    } else if (event.type !== 'pointercancel' && Math.abs(distance) >= 35) move(distance < 0 ? -reveal : reveal);
    else move(0);
    dragging = false;
    setTimeout(() => { suppressClick = false; }, 0);
  }
  row.addEventListener('pointerup', finish);
  row.addEventListener('pointercancel', finish);
  button.onclick = event => {
    if (suppressClick) { suppressClick = false; event.preventDefault(); return; }
    if (offset) { move(0); return; }
    element('account-error').hidden = true;
    send({action:'copy-account', id:row.dataset.id});
  };
  button.oncontextmenu = event => event.preventDefault();
}
function renderAccounts(accounts, busy) {
  displayedAccounts = accounts; accountsBusy = busy;
  const list = element('accounts');
  const existing = new Map([...list.children].map(row => [row.dataset.id, row]));
  const desired = [];
  for (const account of accounts) {
    if (!account.label.toLocaleLowerCase().includes(element('search').value.trim().toLocaleLowerCase())) continue;
    let row = existing.get(account.id);
    if (!row) {
      row = document.createElement('div'); row.className = 'account'; row.dataset.id = account.id;
      const button = document.createElement('button'); button.className = 'account-send';
      for (const className of ['account-label', 'account-code', 'remaining']) {
        const span = document.createElement('span'); span.className = className; button.append(span);
      }
      const edit = document.createElement('button'); edit.className = 'account-action edit'; edit.hidden = true;
      edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L4.8 16zM14.5 6.5l3 3"/></svg>';
      const remove = document.createElement('button'); remove.className = 'account-action remove'; remove.hidden = true;
      remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 4h6M6 7l1 13h10l1-13M10 10v7M14 10v7"/></svg>';
      const face = document.createElement('div'); face.className = 'account-face';
      const favorite = document.createElement('button'); favorite.className = 'account-favorite'; favorite.type = 'button';
      favorite.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6 1-4.8 4.6 1.1 6.6-5.8-3.1-5.8 3.1 1.1-6.6-4.8-4.6 6.6-1Z"/></svg>';
      favorite.onclick = () => send({action:'favorite-account', id:row.dataset.id, favorite:favorite.getAttribute('aria-pressed') !== 'true'});
      face.append(button,favorite);
      row.append(edit,remove,face);
      installSwipe(row,button);
    }
    existing.delete(account.id);
    const button = row.querySelector('.account-send');
    button.setAttribute('aria-label','Copy code for ' + account.label + '. Touch and hold to type over Bluetooth.');
    row.querySelector('.remove').setAttribute('aria-label','Remove ' + account.label);
    row.querySelector('.edit').setAttribute('aria-label','Edit ' + account.label);
    const favorite = row.querySelector('.account-favorite');
    favorite.setAttribute('aria-label', 'Favorite ' + account.label);
    favorite.setAttribute('aria-pressed', String(account.favorite === true));
    favorite.disabled = busy;
    const values = {
      '.account-label': account.label,
      '.account-code': account.code.length === 6 ? account.code.slice(0,3) + ' ' + account.code.slice(3) : account.code,
      '.remaining': account.remaining == null ? 'Counter based' : account.remaining + ' seconds remaining',
    };
    for (const [selector, value] of Object.entries(values)) {
      const target = row.querySelector(selector);
      if (target.textContent !== value) target.textContent = value;
    }
    row.querySelector('.remaining').style.setProperty('--progress', account.remaining == null ? '100' : String(100 * account.remaining / account.period));
    row.querySelector('.remaining').hidden = account.remaining == null;
    desired.push(row);
  }
  for (const row of existing.values()) row.remove();
  for (let i = 0; i < desired.length; i++) {
    if (list.children[i] !== desired[i]) list.insertBefore(desired[i], list.children[i] || null);
  }
}
window.receive = state => {
  const wasUnlocked = authUnlocked;
  authUnlocked = !!state.authUnlocked;
  element('export-qr').disabled = !authUnlocked || !state.accounts?.length;
  if (!authUnlocked || state.authForeground === false) {
    if (element('transfer-dialog').open) element('transfer-dialog').close();
    if (qrDialog.open) window.clearTransfer();
  }
  if (wasUnlocked && !authUnlocked) {
    searchFocusedInitially = false;
    autoUnlockRequested = false;
    for (const id of ['add-choice','add-manual','remove-dialog','edit-dialog']) if (element(id).open) element(id).close();
  }
  if (state.authError) { element('auth-error').textContent = state.authError; element('auth-error').hidden = false; pendingAdd = false; pendingImport = false; pendingBackup = ''; if (state.pendingRestore) send({action:'cancel-backup'}); }
  if (authUnlocked) {
    autoUnlockRequested = false; element('auth-error').textContent = ''; element('auth-error').hidden = true;
    if (pendingAdd) { pendingAdd = false; if (!element('add-choice').open) addCode(); }
    if (pendingBackup) { const mode = pendingBackup; pendingBackup = ''; openBackup(mode); }
    if (pendingImport) { pendingImport = false; send({action:'import-image'}); }
    if (choosingBackup && state.pendingRestore) {
      choosingBackup = false;
      openBackup('restore', state.restoreName || 'Selected backup');
    }
  }
  if ((state.hasAccounts || state.pendingScan || state.pendingRestore) && !authUnlocked && !state.transferPending && state.authForeground && !state.sharePresentation && !autoUnlockRequested) {
    autoUnlockRequested = true; send({action:'unlock'});
  }
  vaultUnavailable = !!state.vaultError;
  if (state.vaultError) {
    element('auth-error').textContent = 'Cannot open the saved codes. Restore an encrypted backup from the menu. ' + state.vaultError;
    element('auth-error').hidden = false;
  }
  if (backupSubmitted) {
    element('backup-submit').disabled = !!state.backupBusy;
    if (state.backupResult) {
      if (backupMode === 'restore' && state.backupResult === 'Encrypted backup restored.') {
        element('backup-dialog').close();
      } else {
      element('backup-message').classList.toggle('error', state.backupResult.startsWith('error:'));
      element('backup-message').textContent = state.backupResult.replace(/^error:/, '');
      }
    }
  }
  element('export-backup').disabled = !state.hasAccounts || !!state.vaultError || !!state.backupBusy;
  element('restore-backup').disabled = !!state.backupBusy;
  document.body.classList.toggle('share-mode', !!state.sharePresentation);
  element('status').textContent = state.status === 'Text sent.' ? (state.connected ? 'Connected' : 'Disconnected') : state.status;
  element('share-status').textContent = state.status;
  const pairedName = state.connectedName || '';
  element('account-status').classList.toggle('connected', !!state.connected);
  element('paired-name').textContent = pairedName;
  element('account-status').setAttribute('aria-label', [pairedName, state.status, 'Open keyboard settings'].filter(Boolean).join('. '));
  element('enter').checked = !!state.appendEnter;
  connected = !!state.connected; element('connect').textContent = connected ? 'Disconnect' : 'Connect';
  element('connect').classList.toggle('disconnect', connected);
  element('send').disabled = !connected || !!state.busy; element('devices').disabled = !!state.busy;
  const key = JSON.stringify(state.devices || []);
  if (key !== devicesKey) {
    devicesKey = key;
    const prompt = new Option('Share code with…', '');
    prompt.disabled = true;
    element('devices').replaceChildren(prompt, ...(state.devices || []).map(device => new Option(device.name || 'Unnamed computer', device.address)));
    element('devices').add(new Option('Pair new computer…','__pair_new__'));
  }
  selectedHost = state.connected ? state.selected || '' : '';
  if (element('devices').value !== selectedHost) element('devices').value = selectedHost;
  const accounts = state.accounts || [];
  const accountsExist = !!state.hasAccounts || !!accounts.length;
  document.body.classList.toggle('authenticator', accountsExist || setupMode || !!state.authenticatorOnly);
  if (state.authenticatorOnly) element('empty-introduction').hidden = accountsExist || !authUnlocked;
  if (accountsExist && setupMode) setSetupMode(false);
  if (hasAccounts !== accountsExist || !element('keyboard-settings').isConnectedToView) {
    hasAccounts = accountsExist;
    if (hasAccounts) element('settings').querySelector('h2').after(element('keyboard-settings'));
    else element('initial-settings').prepend(element('keyboard-settings'));
    element('keyboard-settings').isConnectedToView = true;
  }
  element('auth-lock').hidden = !hasAccounts || authUnlocked;
  element('accounts').hidden = !hasAccounts || !authUnlocked;
  element('account-status').hidden = !hasAccounts || !authUnlocked;
  element('add').hidden = (hasAccounts && !authUnlocked) || element('add-choice').open;
  renderAccounts(accounts, !!state.busy);
  if (typeof state.hasAccounts === 'boolean') document.body.classList.remove('starting');
  if (accountsExist && authUnlocked && !state.sharePresentation && !searchFocusedInitially && !document.querySelector('dialog[open]')) {
    searchFocusedInitially = true;
    element('search').focus({preventScroll:true});
  }
};
send({action:'ready'});
