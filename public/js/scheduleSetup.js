document.querySelectorAll('.schedule-editor-day').forEach((card) => {
  const checkbox = card.querySelector('input[type="checkbox"]');
  checkbox.addEventListener('change', () => card.classList.toggle('is-required', checkbox.checked));
});
