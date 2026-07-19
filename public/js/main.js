'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const errorSummary = document.querySelector('[data-error-summary]');
  if (errorSummary) errorSummary.focus();

  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (!window.confirm(form.dataset.confirm)) event.preventDefault();
    });
  });

  document.querySelectorAll('form').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (event.defaultPrevented) return;
      const button = form.querySelector('button[type="submit"]');
      if (!button) return;
      button.dataset.originalLabel = button.textContent;
      button.textContent = button.dataset.loadingLabel || 'Working…';
      button.setAttribute('aria-busy', 'true');
      button.disabled = true;
    });
  });
});
