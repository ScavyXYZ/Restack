import { JSDOM } from 'jsdom';
import exportSvc from '../../../src/services/exportSvc';
import localDbSvc from '../../../src/services/localDbSvc';
import extensionSvc from '../../../src/services/extensionSvc';
import store from '../../../src/store';
import welcomeFile from '../../../src/data/welcomeFile.md';

describe('standalone HTML scrolling', () => {
  it.each([false, true])('keeps the complete Welcome file in a scrollable document (TOC: %s)', async (includeToc) => {
    const fileId = 'welcome-export-regression';
    store.state.file.itemsById[fileId] = { id: fileId, name: 'Welcome file' };
    vi.spyOn(localDbSvc, 'loadItem').mockResolvedValue({ text: welcomeFile, properties: '' });
    vi.spyOn(extensionSvc, 'sectionPreview').mockResolvedValue();
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/editor.css';
    document.head.appendChild(stylesheet);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      text: async () => 'body { position: fixed; overflow: hidden; height: 100%; } .stackedit__right { position: absolute; left: 250px; }',
    }));
    let exported;
    try {
      exported = new JSDOM(await exportSvc.renderHtml(fileId, { includeToc }));
      const { document: output, getComputedStyle } = exported.window;
      const bodyStyle = getComputedStyle(output.body);
      expect(bodyStyle.position).toBe('static');
      expect(bodyStyle.overflow).toBe('visible');
      expect(bodyStyle.height).toBe('auto');
      expect(getComputedStyle(output.querySelector('.stackedit__right')).position).toBe('relative');
      const headings = [...output.querySelectorAll('.stackedit__html h1, .stackedit__html h2')].map(node => node.textContent);
      expect(headings[0]).toBe('Welcome to Restack!');
      expect(headings.at(-1)).toBe('Почніть із власної нотатки');
      expect(headings).toHaveLength((welcomeFile.match(/^#{1,2} /gm) || []).length);
      expect(output.querySelector('.stackedit__html').textContent).toContain('Репозиторій Restack');
      expect(Boolean(output.querySelector('.stackedit__toc'))).toBe(includeToc);
    } finally {
      exported?.window.close();
      stylesheet.remove();
      delete store.state.file.itemsById[fileId];
      vi.unstubAllGlobals();
    }
  });
});
