(() => {
  const tracker = document.querySelector('#workout-tracker');
  if (!tracker) return;
  const banner = document.querySelector('#geofence-banner');
  const title = document.querySelector('#geofence-title');
  const message = document.querySelector('#geofence-message');

  function setBanner(status, heading, detail) {
    banner.removeAttribute('aria-busy');
    banner.className = `geofence-banner is-${status}`;
    title.textContent = heading;
    message.textContent = detail;
  }

  function updateState(state) {
    document.querySelector('#verified-time').textContent = state.verifiedDisplay;
    document.querySelector('#progress-label').textContent = `${state.progressPercentage}%`;
    document.querySelector('#workout-progress').value = state.progressPercentage;
    if (state.geofenceStatus === 'inside')
      setBanner(
        'inside',
        'Inside gym · time verifying',
        'Your latest server-verified interval counted.',
      );
    else if (state.geofenceStatus === 'poor_accuracy')
      setBanner(
        'poor_accuracy',
        'Verification paused · poor accuracy',
        'Move near a window or outdoors while staying at the gym.',
      );
    else
      setBanner(
        'outside',
        'Verification paused · outside gym',
        'Return inside the configured gym radius to resume verification.',
      );
    if (state.completionUrl) window.location.assign(state.completionUrl);
  }

  async function sendPosition(position) {
    banner.setAttribute('aria-busy', 'true');
    const response = await fetch(`/workouts/${tracker.dataset.sessionId}/samples`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        _csrf: tracker.dataset.csrf,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      }),
    });
    const payload = await response.json();
    banner.removeAttribute('aria-busy');
    if (!response.ok) throw new Error(payload.error || 'Verification failed.');
    updateState(payload.state);
  }

  function sampleLocation() {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        sendPosition(position).catch((error) =>
          setBanner('error', 'Verification paused', error.message),
        ),
      (error) => {
        const denied = error.code === error.PERMISSION_DENIED;
        setBanner(
          'error',
          denied
            ? 'Verification paused · permission denied'
            : 'Verification paused · location unavailable',
          denied
            ? 'Restore location permission to continue verified time.'
            : 'Check location services and keep this page open.',
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  sampleLocation();
  window.setInterval(sampleLocation, 30000);
})();
