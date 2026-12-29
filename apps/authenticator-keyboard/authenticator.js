import {decodeUTF8} from '../../js/utf8.js';
import {backupRequest, serializeBackup, readBackup} from './backup-format.js';
import {transferPages, transferQR} from './google-authenticator-export.js';
import {parseOtpAuth} from './otpauth.js';
import {parseGoogleAuthenticatorExport} from './google-authenticator-import.js';
import {accountName, mergeBackup, setupKeyBytes} from './account-policy.js';
import {displayAccounts, useAccount, setFavorite} from './accounts.js';
import {computerDevices} from './keyboard.js';
import {Presentation} from './presentation.js';

export function acceptQR(value) {
  return /^otpauth(?:-migration)?:\/\//i.test(value);
}

export class Authenticator {
  constructor(app, device) {
    this.app = app;
    this.device = device;
    this.presentation = new Presentation();
    this.digest = (account, counter) => {
      const secret = setupKeyBytes(account.secret);
      try { return device.hmac(account.algorithm, secret, counter); }
      finally { secret.fill(0); }
    };
  }
  back() {
    this.app.evaluate('window.handleBack()');
    return true;
  }
  scannerError() {
    this.app.evaluate("document.querySelector('#scanner-title').textContent='This is not an authenticator setup QR code.'");
  }
  scannerStarted() {
    this.app.evaluate("document.documentElement.classList.add('scanning');document.body.classList.add('scanning')");
  }
  scannerFinished(reopenChoice) {
    this.app.evaluate(`document.documentElement.classList.remove('scanning');document.body.classList.remove('scanning');window.scannerFinished(${!!reopenChoice})`);
  }
  torchChanged(enabled) {
    if (enabled === null) this.app.evaluate("document.querySelector('#scanner-title').textContent='Flashlight unavailable'");
    else this.app.evaluate(`document.querySelector('#scanner-torch').setAttribute('aria-pressed','${!!enabled}')`);
  }
  started() {
    this.backupJob = this.device.backupJob;
    this.presentation.sizeWindow(this.device.presentationState());
    this.setSetupMode(false);
  }
  refresh() {
    const {app, device} = this;
    try {
      if (device.supportsKeyboard) this.refreshKeyboard();
      else app.state = {authenticatorOnly:true, status:''};
      app.state.authUnlocked = device.unlocked;
      app.state.authForeground = device.foreground;
      app.state.hasAccounts = device.hasAccounts;
      app.state.authError = device.authentication?.takeError() || device.authError;
      if (!app.state.authUnlocked) this.closeAccounts();
      app.state.accounts=[];
      try {
        if (app.state.authUnlocked && !this.accounts) this.accounts=this.openVault();
        if (this.accounts) app.state.accounts=displayAccounts(this.accountSnapshot(), Math.floor(Date.now() / 1000), this.digest);
      } catch (error) {
        this.closeAccounts();
        app.state.vaultError=String(error.message || error);
        app.state.authUnlocked=device.unlocked;
      }
      if (this.backupJob) this.refreshBackup();
      if (this.accounts && device.imageResult) {
        const scanned = device.imageResult;
        device.imageResult = '';
        if (scanned.startsWith('error:')) app.actionResult('scan', scanned.slice(6));
        else this.importQR(scanned);
      }
    } catch (error) {
      app.state = {...app.state, status:error.message};
    }
    app.state.transferPending = !!this.pendingTransfer;
    app.send();
    if (this.pendingTransfer) {
      if (app.state.authError || app.state.vaultError || Date.now() > this.pendingTransfer.until) {
        this.cancelTransfer();
      } else if (device.unlocked && device.foreground && this.accounts) {
        const {ids} = this.pendingTransfer;
        this.pendingTransfer = null;
        try {
          const records = new Map(this.accountSnapshot().map(record => [record.id, record]));
          const selected = ids.map(id => records.get(id));
          if (selected.includes(undefined)) throw Error('Accounts changed. Select them again.');
          const pages = transferPages(selected);
          const batchId = parseInt(device.newAccountId().replace(/-/g, '').slice(0, 8), 16) & 0x7fffffff;
          this.transfer = {pages, batchId, until:Date.now() + 120000};
          this.showTransfer(0);
        } catch (error) {
          this.cancelTransfer();
          app.actionResult('export-qr', error.message);
        }
      }
    }
    if (this.transfer && (!device.foreground || !device.unlocked || Date.now() > this.transfer.until)) {
      this.cancelTransfer();
      app.evaluate('window.clearTransfer()');
    }
  }
  startTransfer(ids) {
    this.requireAccounts();
    if (!this.device.foreground || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length)
      throw Error('Select the accounts to transfer.');
    this.cancelTransfer();
    // Discard the open vault before requesting fresh device authentication.
    this.closeAccounts();
    this.device.authentication?.lock();
    if (this.device.unlocked) throw Error('Could not lock the vault for transfer.');
    this.pendingTransfer = {ids, until:Date.now() + 60000};
    this.app.state.accounts = [];
    this.app.state.authUnlocked = false;
    this.app.state.transferPending = true;
    try { this.device.unlock(); }
    catch (error) { this.cancelTransfer(); throw error; }
  }
  showTransfer(index) {
    this.requireAccounts();
    const session = this.transfer;
    if (!this.device.foreground || !session || Date.now() > session.until ||
        !Number.isInteger(index) || index < 0 || index >= session.pages.length)
      throw Error('Start a new transfer.');
    const rows = transferQR(session.pages, index, session.batchId);
    this.app.evaluate('window.showTransfer(' + JSON.stringify({rows, index, total:session.pages.length}) + ')');
  }
  cancelTransfer() {
    this.pendingTransfer = null;
    this.transfer = null;
    this.app.state.transferPending = false;
  }
  importQR(value) {
    try {
      this.requireAccounts();
      if (!acceptQR(value)) throw Error('This is not an authenticator setup QR code.');
      this.addUri(value);
      this.app.actionResult('add-uri', '');
    } catch (error) { this.app.actionResult('scan', error.message); }
  }
  refreshKeyboard() {
    const {app, device, presentation} = this;
    device.receiveShare(false);
    presentation.poll(device.presentationState());
    device.updateFocus(presentation.focused);
    device.pollPending();
    app.state = device.keyboardState();
    app.state.devices = computerDevices(app.state.devices);
    app.state.sharePresentation = presentation.share;
    device.pollKeyboardSender();
    if (app.state.candidatesNeeded)
      device.supplyCandidates(app.state.preferredAddress ? [app.state.preferredAddress] : []);
    app.state.appendEnter = device.appendEnter();
    device.pollImage();
    device.pollScanner();
    app.state.pendingScan = !!device.imageResult;
    presentation.setAuthenticator(device.hasAccounts || !!this.setupMode);
    device.applyWindowMode(device.scanner ? 2 : presentation.mode);
  }
  refreshBackup() {
    const {app} = this;
    this.backupJob.poll();
    app.state.pendingRestore=this.backupJob.hasRestore;
    app.state.restoreName=this.backupJob.restoreName;
    if (app.state.pendingRestore && this.backupPassword && app.state.authUnlocked && !this.backupWorker) this.decryptBackup();
    this.pollBackup();
    app.state.backupBusy=(this.backupJob.busy && !this.backupJob.hasRestore) || !!this.backupWorker;
    const backupResult=this.backupJob.takeResult();
    if (backupResult) { this.backupResult=backupResult; this.backupPassword=null; }
    app.state.backupResult=this.backupResult || '';
  }
  lock() {
    // Android may stop the activity while its credential screen is open.
    if (!this.device.authentication?.prompting) this.cancelTransfer();
    this.closeAccounts();
  }
  ensureUnlocked() {
    if (!this.device.unlocked) throw Error('Unlock the authenticator first');
  }
  requireAccounts() {
    this.ensureUnlocked();
    if (!this.accounts) throw Error('Unlock the authenticator first');
  }
  openVault(recovering = false) { return this.device.openVault(recovering); }
  newAccountId() { return this.device.newAccountId(); }
  addAccount(label,secret,type) {
    this.requireAccounts();
    this.addAccounts([{label, secret, type, algorithm:'SHA1', digits:6, period:30, counter:0n}], 'This account is already added');
  }
  addUri(uri) {
    this.requireAccounts();
    if (/^otpauth-migration:/i.test(uri)) {
      this.addAccounts(parseGoogleAuthenticatorExport(uri), 'No new supported accounts found in this export');
      return;
    }
    this.addAccounts([parseOtpAuth(uri)], 'This account is already added');
  }
  addAccounts(accounts, duplicateMessage) {
    const existing = this.accountSnapshot();
    const merged = mergeBackup(existing, {version:1, accounts}, () => this.newAccountId());
    if (merged.length === existing.length) throw Error(duplicateMessage);
    this.accounts.save(merged);
  }
  chooseBackup() {
    this.backupResult = '';
    this.backupJob.start(false);
  }
  backup(mode,password) {
    this.ensureUnlocked();
    this.backupResult='';
    if (!password || password.length > 1024 || (mode === 'export' && password.length < 12))
      throw Error(mode === 'export' ? 'Use at least 12 characters for your backup password.' : 'Enter the backup password.');
    if (this.backupWorker || (this.backupJob.busy && !(mode === 'restore' && this.backupJob.hasRestore))) throw Error('A backup operation is already in progress.');
    if (mode==='export') {
      this.requireAccounts();
      const plaintext = serializeBackup(this.accountSnapshot());
      const bytes = this.device.encodeText(plaintext);
      try { this.backupWorker = this.device.backupWorker(backupRequest('encrypt', password, bytes)); }
      finally { bytes.fill(0); }
      this.backupMode = 'export';
    } else {
      this.backupPassword=password;
      if (!this.backupJob.hasRestore) { this.backupPassword=null; throw Error('Choose a backup file first.'); }
    }
  }
  decryptBackup() {
    this.ensureUnlocked();
    const document = this.backupJob.takeDocument();
    if (!document) return;
    try {
      this.backupWorker = this.device.backupWorker(backupRequest('decrypt', this.backupPassword, document));
      this.backupMode = 'restore'; this.backupPassword = null;
    } catch (error) {
      this.backupPassword = null;
      this.backupJob.finishRestore(false);
      throw error;
    } finally { document.fill(0); }
  }
  pollBackup() {
    if (!this.backupWorker) return;
    let bytes;
    try {
      bytes = this.backupWorker.poll();
      if (bytes === undefined) return;
      this.backupWorker = null;
      if (this.backupMode === 'restore') {
        this.finishRestore(decodeUTF8(bytes));
      }
      else {
        this.ensureUnlocked();
        this.backupJob.start(true, bytes);
      }
    } catch (error) {
      this.backupWorker = null;
      this.backupResult = String(error).includes('AEADBadTagException') ?
        'error:The password is incorrect, or the backup has been damaged.' :
        'error:Could not process the backup. Check the file and try again.';
      if (this.backupMode === 'restore') this.backupJob.finish(this.backupResult);
    } finally { bytes?.fill(0); }
  }
  finishRestore(plaintext) {
    let vault = this.accounts, temporary = false, success = false;
    try {
      this.ensureUnlocked();
      const data = readBackup(this.device, plaintext);
      if (!vault) {
        try { vault = this.openVault(); }
        catch (error) {
          if (!this.device.canRecover(error)) throw error;
          vault = this.openVault(true);
        }
        temporary = true;
      }
      const existing = vault.snapshot();
      const merged = mergeBackup(existing, data, () => this.newAccountId());
      vault.save(merged);
      success = true;
    } finally {
      if (temporary && vault) vault.close();
      this.backupJob.finishRestore(success);
    }
  }
  cancelBackup() {
    this.backupPassword = null;
    if (this.backupWorker) {
      this.backupJob.retire(this.backupWorker);
      this.backupWorker = null;
    }
    this.backupJob.cancel();
  }
  closeAccounts() {
    if (!this.accounts) return;
    this.accounts.close();
    this.accounts=null;
  }
  accountCode(id) {
    this.requireAccounts();
    const result = useAccount(this.accountSnapshot(), id, Math.floor(Date.now() / 1000), this.digest);
    this.accounts.save(result.accounts);
    return result.code;
  }
  accountSnapshot() { return this.accounts.snapshot(); }
  useAccount(id) { this.device.queueText(this.accountCode(id)); }
  copyAccount(id) { this.device.copySensitive(this.accountCode(id), 'Authenticator code'); }
  removeAccount(id) {
    this.requireAccounts();
    this.accounts.save(this.accountSnapshot().filter(account => account.id !== id));
  }
  favoriteAccount(id, favorite) {
    this.requireAccounts();
    this.accounts.save(setFavorite(this.accountSnapshot(), id, favorite));
  }
  renameAccount(id,label) {
    this.requireAccounts();
    const name = accountName(label), accounts = this.accountSnapshot();
    const account = accounts.find(value => value.id === id);
    if (!account) throw Error('Account not found');
    account.label = name;
    this.accounts.save(accounts);
  }
  showControls() {
    this.presentation.showControls();
    this.device.applyWindowMode(this.presentation.mode);
  }
  setSetupMode(active) {
    if (!this.device.supportsKeyboard) return;
    this.setupMode = active;
    this.presentation.setAuthenticator(active || this.device.hasAccounts);
    this.device.applyWindowMode(this.presentation.mode);
  }
}
