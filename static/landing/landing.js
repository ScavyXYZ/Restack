// This local demonstration never reads the user's workspace.
document.querySelectorAll('[data-view]').forEach((button) => {
  button.addEventListener('click', () => {
    const markdown = button.dataset.view === 'markdown';
    document.querySelector('#sample-preview').hidden = markdown;
    document.querySelector('#sample-markdown').hidden = !markdown;
    document.querySelectorAll('[data-view]').forEach((option) => {
      option.setAttribute('aria-pressed', String(option === button));
    });
  });
});
