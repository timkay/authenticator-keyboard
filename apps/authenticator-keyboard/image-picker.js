// Use WebKit's native camera / photo picker and limit the size before crossing the bridge.
const photo = document.createElement('input');
photo.type = 'file';
photo.accept = 'image/*';
photo.hidden = true;
document.body.append(photo);
for (const [id, camera] of [['scan', true], ['import-image', false]]) {
  element(id).onclick = () => {
    if (camera) photo.setAttribute('capture', 'environment'); else photo.removeAttribute('capture');
    photo.click();
  };
}
photo.onchange = async () => {
  const file = photo.files[0];
  if (!file) return;
  element('scan-error').textContent = '';
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const encoded = canvas.toDataURL('image/jpeg', 0.75).split(',')[1];
    if (!encoded || encoded.length > 1000000) throw Error('Crop the photo around the QR code and try again.');
    send({action:'qr-image', image:encoded});
  } catch (error) { element('scan-error').textContent = error.message; }
  finally { photo.value = ''; URL.revokeObjectURL(url); }
};
