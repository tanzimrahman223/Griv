(() => {
  const form = document.querySelector('#checkin-form');
  if (!form) return;
  const requestButton = document.querySelector('#request-location');
  const startButton = document.querySelector('#start-workout');
  const status = document.querySelector('#location-status');

  function radians(value) {
    return (value * Math.PI) / 180;
  }
  function distanceMeters(first, second) {
    const latitudeDelta = radians(second.latitude - first.latitude);
    const longitudeDelta = radians(second.longitude - first.longitude);
    const a =
      Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(radians(first.latitude)) *
        Math.cos(radians(second.latitude)) *
        Math.sin(longitudeDelta / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function setStatus(kind, title, message) {
    status.className = `location-status is-${kind}`;
    status.querySelector('strong').textContent = title;
    status.querySelector('p').textContent = message;
  }

  requestButton.addEventListener('click', () => {
    startButton.disabled = true;
    requestButton.disabled = true;
    requestButton.setAttribute('aria-busy', 'true');
    requestButton.textContent = 'Checking…';
    setStatus(
      'checking',
      'Checking location…',
      'Keep this page open while your browser finds a precise position.',
    );
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        requestButton.disabled = false;
        requestButton.removeAttribute('aria-busy');
        requestButton.textContent = 'Check again';
        const maxAccuracy = Number(form.dataset.maxAccuracy);
        if (coords.accuracy > maxAccuracy) {
          setStatus(
            'error',
            'Location accuracy is too low',
            `Accuracy is ±${Math.round(coords.accuracy)}m. Move near a window or outdoors and try again.`,
          );
          return;
        }
        const distance = distanceMeters(
          { latitude: coords.latitude, longitude: coords.longitude },
          {
            latitude: Number(form.dataset.gymLatitude),
            longitude: Number(form.dataset.gymLongitude),
          },
        );
        if (distance > Number(form.dataset.gymRadius)) {
          setStatus(
            'error',
            'You are outside the gym radius',
            `You are approximately ${Math.round(distance)}m from your selected gym.`,
          );
          return;
        }
        document.querySelector('#checkin-latitude').value = coords.latitude;
        document.querySelector('#checkin-longitude').value = coords.longitude;
        document.querySelector('#checkin-accuracy').value = coords.accuracy;
        startButton.disabled = false;
        setStatus(
          'success',
          'Inside gym · ready',
          `Position verified in your browser with ±${Math.round(coords.accuracy)}m accuracy. The server will verify it again.`,
        );
      },
      (error) => {
        requestButton.disabled = false;
        requestButton.removeAttribute('aria-busy');
        requestButton.textContent = 'Try again';
        const denied = error.code === error.PERMISSION_DENIED;
        setStatus(
          'error',
          denied ? 'Location permission denied' : 'Location unavailable',
          denied
            ? 'Allow location access in your browser settings, then try again.'
            : 'Your position could not be determined. Check location services and try again.',
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
})();
