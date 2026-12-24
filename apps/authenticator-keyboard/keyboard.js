// USB HID keyboard usages for printable characters on a US keyboard.
// Each pair is [modifier, key usage]; the native sender handles report timing.
export function keyboardReports(text) {
  if (!text || text.length > 4096) throw Error('Share between 1 and 4096 characters.');
  const result = [];
  const plain = "-=[]\\;'`,./", shifted = '_+{}|:"~<>?';
  const usages = [45, 46, 47, 48, 49, 51, 52, 53, 54, 55, 56];
  for (const character of text) {
    const value = character.codePointAt(0);
    let code, modifier = 0;
    if (value >= 97 && value <= 122) code = value - 97 + 4;
    else if (value >= 65 && value <= 90) { code = value - 65 + 4; modifier = 2; }
    else if (value >= 49 && value <= 57) code = value - 49 + 30;
    else if (character === '0') code = 39;
    else if (character === ' ') code = 44;
    else {
      let index = plain.indexOf(character);
      if (index >= 0) code = usages[index];
      else if ((index = shifted.indexOf(character)) >= 0) { code = usages[index]; modifier = 2; }
      else if ((index = '!@#$%^&*()'.indexOf(character)) >= 0) { code = index === 9 ? 39 : 30 + index; modifier = 2; }
      else throw Error('This keyboard supports printable English (US) characters only.');
    }
    result.push(modifier, code);
  }
  return result;
}
// Android reports a major device class; computers and devices that omit their
// class are candidates, while known mice, keyboards and phones are not.
export function computerDevices(devices) {
  return devices.filter(device => device.majorClass == null || device.majorClass === 0x100 || device.majorClass === 0x1f00)
    .sort((a, b) => {
      const rank = Number(b.majorClass === 0x100) - Number(a.majorClass === 0x100);
      const first = (a.name || a.address).toLowerCase();
      const second = (b.name || b.address).toLowerCase();
      return rank || (first < second ? -1 : first > second ? 1 : 0);
    });
}

// Try the last connected computer first, then the other paired computers by name.
export function orderedComputers(devices, preferred) {
  return computerDevices(devices).sort((a, b) => {
    if (a.address === preferred && b.address !== preferred) return -1;
    if (b.address === preferred && a.address !== preferred) return 1;
    const first = String(a.name ?? 'null').toLowerCase();
    const second = String(b.name ?? 'null').toLowerCase();
    return first < second ? -1 : first > second ? 1 : 0;
  }).map(device => device.address);
}
