import landingHtml from '../../../static/landing/index.html';

describe('landing page navigation', () => {
  it('uses the Notebook navigation link to reach its section without jQuery', () => {
    const landing = new DOMParser().parseFromString(landingHtml, 'text/html');
    const notebookLink = landing.querySelector('.glass-nav a[href="#anchor"]');

    expect(notebookLink.textContent).toBe('Notebook');
    expect(landing.querySelector('#anchor')).not.toBeNull();
    expect(landing.querySelector('script[src*="jquery"]')).toBeNull();
  });
});
