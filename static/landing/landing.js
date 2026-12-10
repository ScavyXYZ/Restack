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

const header = document.querySelector('.site-header');
const notebookAction = document.querySelector('.header-open');

if (header && notebookAction) {
  const headerObserver = new IntersectionObserver(([entry]) => {
    notebookAction.classList.toggle(
      'header-open--expanded',
      entry.boundingClientRect.top < 0 && entry.intersectionRatio <= 0.9,
    );
  }, { threshold: 0.9 });
  headerObserver.observe(header);
}
