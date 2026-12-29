import {SecureInputWindow} from '../../js/nicotine/secure-input/window.js';
import {Authenticator, acceptQR} from './authenticator.js';
import {computerDevices, keyboardReports} from './keyboard.js';
import {File} from '../../js/nicotine/file.js';
class AuthenticatorKeyboard extends SecureInputWindow {
  constructor() {
    super({
      input:{keyboardReports, filterDevices:computerDevices, acceptQR,
        reason:'Authenticate to use your codes', backupName:'Authenticator-Keyboard.authbackup'},
      id:'authenticator-keyboard',title:'Authenticator Keyboard',identifier:'com.thingcontrol.authenticatorkeyboard',
      url:'https://authenticator-keyboard.nicotine.invalid/',page:()=>{},documentHTML:'',reload:false});
    this.codes = new Authenticator(this, this.device);
    this.ready=false; this.state={status:'Choose a paired computer, or pair a new one.',devices:[]};
  }
  run() {
    this.prepare();
    let html = new File('./index.html').text().replace('<!-- logo -->',()=>new File('./icon.svg').text())
      .replace('<!-- version -->',this.version).replace('/* view */',()=>new File('./view.js').text());
    if (!this.device.supportsKeyboard) html = this.authenticatorDocument(html);
    return this.openInput(html, this.codes);
  }
  authenticatorDocument(html) {
    const css = '<style>#initial-settings,#account-status,#export-backup,#restore-backup{display:none!important}</style>';
    return html.replace('</head>', css + '</head>').replace('<body class="starting">','<body class="starting authenticator-only">')
      .replace(/(<div id="empty-introduction">)[\s\S]*?<\/div>/, '$1<p>Add an account to generate codes. Tap a code to copy it.</p></div>')
      .replace('</script></body>', () => '\n' + new File('./image-picker.js').text() + '\n</script></body>');
  }
  send() { if(this.ready) this.evaluate('window.receive('+JSON.stringify(this.state)+')'); }
  actionResult(action,error) {
    if(this.ready) this.evaluate('window.actionResult('+JSON.stringify({action,error})+')');
  }
  appSettings() {
    if (!this.device.supportsKeyboard) return [];
    const s = this.state;
    const devices = (s.devices || []).map(device => ({value:device.address,label:device.name || 'Unnamed computer'}));
    devices.unshift({value:'',label:'Share code with…'});
    devices.push({value:'__pair_new__',label:'Pair new computer…'});
    return [
      {id:'computer',type:'choice',label:'Paired computer',value:s.connected ? s.selected : '',options:devices,enabled:!s.busy},
      {id:'connection',type:'button',label:s.connected ? 'Disconnect' : 'Connect',enabled:!s.busy},
      {id:'status',type:'label',label:s.status || ''},
      {id:'text',type:'text',label:'Text to type',value:this.settingsTestText ?? 'Hello, World!'},
      {id:'send',type:'button',label:'Send',enabled:!!s.connected && !s.busy},
      {id:'enter',type:'check',label:'Send Enter after contents',value:!!s.appendEnter},
      {id:'keyboard-note',type:'label',label:'Authenticator Keyboard is a Bluetooth keyboard that types what you share with it to your paired computer. Shared text uses an English (US) keyboard layout.'},
    ];
  }
  changeAppSetting(id, value) {
    if (id === 'text') { this.settingsTestText = value; return; }
    const message = id === 'computer' ? value === '__pair_new__' ? {action:'pair'} : {action:'connect',address:value}
      : id === 'connection' ? {action:this.state.connected ? 'disconnect' : 'connect',address:this.state.selected || ''}
      : id === 'send' ? {action:'send',text:this.settingsTestText ?? 'Hello, World!'}
      : {action:'enter',value};
    this.handleMessage(JSON.stringify(message));
  }
  handleMessage(text) {
    let message;
    try {
      message=JSON.parse(text);
      if(message.action==='ready') this.ready=true;
      else if(message.action==='connect' && message.address) this.device.connect(String(message.address));
      else if(message.action==='connect') this.device.pairing();
      else if(message.action==='pair') this.device.pairing();
      else if(message.action==='disconnect') this.device.disconnect();
      else if(message.action==='enter' && typeof message.value==='boolean') this.device.enter(message.value);
      else if(message.action==='unlock') this.device.unlock();
      else if(message.action==='send' && typeof message.text==='string') this.device.queueText(message.text);
      else if(message.action==='add-account') this.codes.addAccount(String(message.label || ''),String(message.secret || ''),String(message.type || 'totp'));
      else if(message.action==='qr-image' && this.device.readQR) {
        this.codes.requireAccounts();
        this.codes.importQR(this.device.readQR(message.image));
      }
      else if(message.action==='add-uri') this.codes.addUri(String(message.uri || ''));
      else if(message.action==='use-account' && this.state.connected && !this.state.busy) this.codes.useAccount(String(message.id || ''));
      else if(message.action==='copy-account') this.codes.copyAccount(String(message.id || ''));
      else if(message.action==='remove-account') this.codes.removeAccount(String(message.id || ''));
      else if(message.action==='favorite-account' && typeof message.favorite==='boolean') this.codes.favoriteAccount(String(message.id || ''),message.favorite);
      else if(message.action==='rename-account') this.codes.renameAccount(String(message.id || ''),String(message.label || ''));
      else if(message.action==='scan') { this.codes.requireAccounts(); this.device.scan(); }
      else if(message.action==='scan-cancel') this.device.cancelScan();
      else if(message.action==='scan-torch') this.device.torch();
      else if(message.action==='import-image') { this.codes.requireAccounts(); this.device.importImage(); }
      else if(message.action==='export-qr') this.codes.startTransfer(message.ids);
      else if(message.action==='transfer-page') this.codes.showTransfer(message.index);
      else if(message.action==='cancel-transfer') this.codes.cancelTransfer();
      else if(message.action==='choose-backup') this.codes.chooseBackup();
      else if(message.action==='backup' && ['export','restore'].includes(message.mode)) {
        this.codes.backup(message.mode,String(message.password || ''));
        this.state.backupBusy=true;
        this.state.backupResult='';
      }
      else if(message.action==='cancel-backup') this.codes.cancelBackup();
      else if(message.action==='controls') this.codes.showControls();
      else if(message.action==='setup-mode' && typeof message.value==='boolean') this.codes.setSetupMode(message.value);
      else if(message.action==='quit') this.quit();
      if(message.action==='add-account' || message.action==='rename-account') this.actionResult(message.action,'');
    } catch(error) {
      this.state.status=String(error.message || error);
      this.actionResult(message?.action || '',this.state.status);
    }
    this.send();
  }
}
new AuthenticatorKeyboard().start();
