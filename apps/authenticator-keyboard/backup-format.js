// The authenticated prefix identifies our document format. The device service
// appends the KDF parameters, salt, nonce, encrypted document and tag.
export function backupRequest(mode, password, bytes) {
  return {marker:'AUTHBK01', mode, password, bytes};
}

export function serializeBackup(accounts) {
  return JSON.stringify({version:1, accounts});
}

export function readBackup(device, text) {
  // Decode integer counters without converting them to floating point first.
  const {version, records} = device.readRecords(text, 'accounts', 'counter');
  return {version, accounts:records};
}
