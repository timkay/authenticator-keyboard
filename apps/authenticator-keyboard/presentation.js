// The share target starts unobtrusively and reveals status only if sending
// takes longer. Authenticator and keyboard settings use their own sizes.
export class Presentation {
  constructor() {
    this.mode = 0;
    this.share = false;
    this.authenticator = false;
    this.focused = false;
    this.presented = 0n;
    this.revealed = false;
  }
  sizeWindow({pending, returnAfterSend, received}) {
    if (pending && returnAfterSend) {
      this.presented = received;
      this.share = true;
      this.revealed = false;
      this.mode = 1;
    } else this.showControls();
  }
  showControls() { this.share = false; this.authenticator = false; this.mode = 0; }
  setAuthenticator(active) {
    if (this.share || this.authenticator === active) return;
    if (!active) { this.showControls(); return; }
    this.authenticator = true;
    this.mode = 2;
  }
  poll(state) {
    if (state.pending && state.returnAfterSend && state.received !== this.presented) this.sizeWindow(state);
    if (state.focused && !this.focused && state.permitted && this.share && !state.pending && !state.busy) this.showControls();
    this.focused = state.focused;
    if (this.share && !this.revealed && state.now - this.presented >= 700n) {
      this.revealed = true;
      this.mode = 3;
    }
  }
}
