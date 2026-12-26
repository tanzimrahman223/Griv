'use strict';
const form = document.querySelector('#goal-form');
if (form) {
  const category = form.elements.category;
  const verification = form.elements.verification;
  const methods = {
    study: 'timer',
    fitness: 'photo',
    skill: 'photo',
    work: 'timer',
    personal: 'partner',
    other: 'photo',
  };
  const labels = {
    timer: 'timed session',
    photo: 'photo reviewed by your partner',
    location: 'location check',
    partner: 'partner confirmation',
  };
  const descriptions = {
    timer: 'The timer verifies elapsed time, not focus or activity.',
    photo: 'Your partner reviews the photo. Griv does not claim automated image recognition.',
    location:
      'A location check verifies proximity, not completion. Uncertain checks require a photo reviewed by your partner.',
    partner: 'Your partner reviews your written description of the action.',
  };
  function update(choose) {
    const method = methods[category.value];
    document.querySelector('#suggestion').textContent = 'Suggested: ' + labels[method] + '.';
    if (choose) verification.value = method;
    document.querySelector('#method-detail').textContent = descriptions[verification.value];
    document.querySelector('#timer-fields').hidden = verification.value !== 'timer';
    document.querySelector('#location-fields').hidden = verification.value !== 'location';
  }
  category.addEventListener('change', () => update(true));
  verification.addEventListener('change', () => update(false));
  try {
    form.elements.timezone.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    /* fallback */
  }
  document.querySelector('#capture-target').addEventListener('click', () => {
    const status = document.querySelector('#location-fields [data-status]');
    if (!navigator.geolocation) {
      status.textContent = 'Location is unavailable; enter coordinates manually.';
      return;
    }
    status.textContent = 'Getting location…';
    navigator.geolocation.getCurrentPosition(
      (p) => {
        form.elements.latitude.value = p.coords.latitude.toFixed(6);
        form.elements.longitude.value = p.coords.longitude.toFixed(6);
        status.textContent = 'Target location set.';
      },
      () => {
        status.textContent = 'Could not get location. Enter coordinates manually.';
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  });
  update(false);
}
for (const locationForm of document.querySelectorAll('[data-location]')) {
  locationForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const status = locationForm.querySelector('[data-status]');
    if (!navigator.geolocation) {
      status.textContent = 'Location unavailable. Try photo evidence.';
      return;
    }
    status.textContent = 'Getting current location…';
    navigator.geolocation.getCurrentPosition(
      (p) => {
        locationForm.elements.latitude.value = p.coords.latitude;
        locationForm.elements.longitude.value = p.coords.longitude;
        locationForm.elements.accuracy.value = p.coords.accuracy;
        locationForm.submit();
      },
      () => {
        status.textContent = 'Could not get location. Try photo evidence.';
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  });
}
async function asSmallPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.75));
  if (!blob || blob.size > 1024 * 1024) throw new Error('Choose an image under 1 MB.');
  return blob;
}
for (const photoForm of document.querySelectorAll('[data-photo]')) {
  photoForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = photoForm.querySelector('[data-status]');
    const button = photoForm.querySelector('button');
    button.disabled = true;
    status.textContent = 'Preparing private evidence…';
    try {
      const file = await asSmallPhoto(photoForm.elements.photo.files[0]);
      const result = await fetch(photoForm.action, {
        method: 'POST',
        headers: { 'Content-Type': file.type, 'X-CSRF-Token': photoForm.elements._csrf.value },
        body: file,
      });
      if (!result.ok)
        throw new Error(
          (await result.json().catch(() => ({}))).error || 'Upload failed. Try again.',
        );
      window.location.reload();
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
}
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const field = button.parentElement.querySelector('[data-invite]');
    const url = new URL(field.value, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = 'Copied';
    } catch {
      field.value = url;
      field.select();
      button.textContent = 'Copy selected link';
    }
  });
}
for (const f of document.querySelectorAll('[data-confirm]')) {
  f.addEventListener('submit', (event) => {
    if (!window.confirm(f.dataset.confirm)) event.preventDefault();
  });
}
