(() => {
  const radius = document.querySelector('#radius');
  const output = document.querySelector('#radius-output');
  if (radius && output)
    radius.addEventListener('input', () => {
      output.textContent = `${radius.value} meters`;
    });

  window.initGymSetup = async () => {
    const host = document.querySelector('#place-autocomplete-host');
    const mapElement = document.querySelector('#gym-map');
    if (!host || !mapElement || !window.google) return;

    const { PlaceAutocompleteElement } = await google.maps.importLibrary('places');
    const autocomplete = new PlaceAutocompleteElement();
    autocomplete.setAttribute('aria-label', 'Search for a gym or address');
    host.appendChild(autocomplete);

    const latitude = document.querySelector('#latitude');
    const longitude = document.querySelector('#longitude');
    const initial =
      latitude.value && longitude.value
        ? { lat: Number(latitude.value), lng: Number(longitude.value) }
        : { lat: 39.5, lng: -98.35 };
    const map = new google.maps.Map(mapElement, {
      center: initial,
      zoom: latitude.value ? 16 : 4,
      mapTypeControl: false,
      streetViewControl: false,
    });
    let marker = latitude.value ? new google.maps.Marker({ map, position: initial }) : null;

    autocomplete.addEventListener('gmp-select', async (event) => {
      host.setAttribute('aria-busy', 'true');
      const place = event.placePrediction.toPlace();
      await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] });
      if (!place.location) {
        host.removeAttribute('aria-busy');
        return;
      }
      document.querySelector('#name').value = place.displayName || 'Selected gym';
      document.querySelector('#address').value = place.formattedAddress || '';
      latitude.value = place.location.lat();
      longitude.value = place.location.lng();
      if (marker) marker.setMap(null);
      marker = new google.maps.Marker({ map, position: place.location });
      map.setCenter(place.location);
      map.setZoom(17);
      host.removeAttribute('aria-busy');
    });
  };
})();
