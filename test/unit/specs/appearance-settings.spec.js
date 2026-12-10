import yaml from 'js-yaml';
import { flushPromises, mount } from '@vue/test-utils';
import SettingsModal from '../../../src/components/modals/SettingsModal.vue';
import store from '../../../src/store';
import { readAppearanceSettings, updateAppearanceSetting } from '../../../src/libs/appearanceSettings';
import { colorPalettes, getColorPalette, paletteVariables } from '../../../src/data/colorPalettes';

const contrast = (foreground, background) => {
  const luminance = hex => hex.slice(1).match(/../g).slice(0, 3)
    .map(channel => parseInt(channel, 16) / 255)
    .map(channel => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};

describe('appearance preferences', () => {
  it('keeps comments and unrelated nested settings when changing a palette', () => {
    const source = '# My preferences\ncolorPalette: sage # Keep this comment\neditor:\n  inlineImages: false\nshortcuts:\n  mod+j: bold\n';
    const updated = updateAppearanceSetting(source, 'colorPalette', 'ocean');
    expect(updated).toContain('colorPalette: ocean # Keep this comment');
    expect(updated).toContain('# My preferences');
    expect(yaml.load(updated)).toEqual({
      colorPalette: 'ocean', editor: { inlineImages: false }, shortcuts: { 'mod+j': 'bold' },
    });
  });

  it('handles a quoted key without introducing duplicate YAML keys', () => {
    const updated = updateAppearanceSetting('"colorTheme": light\nfontSizeFactor: 1.2\n', 'colorTheme', 'dark');
    expect(yaml.load(updated)).toEqual({ colorTheme: 'dark', fontSizeFactor: 1.2 });
  });

  it('rejects invalid settings while retaining a safe fallback for older stored preferences', () => {
    expect(() => readAppearanceSettings('colorPalette: missing')).toThrow('Choose Sage');
    expect(() => readAppearanceSettings('- sage')).toThrow('mapping');
    expect(() => readAppearanceSettings('colorTheme: system')).toThrow('light or dark');
    expect(readAppearanceSettings('')).toEqual({ colorTheme: 'dark', colorPalette: 'graphite' });
    expect(getColorPalette('missing').id).toBe('graphite');
    expect(paletteVariables('ocean')['--palette-light-surface']).toBe('#f8fafc');
    expect(paletteVariables('ocean')['--palette-dark-surface']).toBe('#19232d');
  });

  it.each(colorPalettes)('keeps readable text, actions, and focus accents in $name', (palette) => {
    ['light', 'dark'].forEach((mode) => {
      const colors = palette[mode];
      [colors.surface, colors.preview, colors.floating, colors.selected].forEach((surface) => {
        expect(contrast(colors.text, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.danger, surface)).toBeGreaterThanOrEqual(4.5);
      });
      expect(contrast(colors.muted, colors.floating)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors['on-action'], colors.action)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors['on-action'], colors['action-hover'])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.accent, colors.floating)).toBeGreaterThanOrEqual(3);
    });
  });
});

describe('settings appearance picker', () => {
  let wrapper;
  let previousSettings;

  beforeEach(async () => {
    previousSettings = store.getters['data/settings'];
    await store.dispatch('data/setSettings', '# Keep me\nfontSizeFactor: 1.2\n');
    store.dispatch('modal/open', 'settings').catch(() => {});
    wrapper = mount(SettingsModal, {
      global: { plugins: [store], stubs: { ModalInner: { template: '<div><slot /></div>' } } },
    });
  });

  afterEach(async () => {
    wrapper.unmount();
    if (store.getters['modal/config']) store.getters['modal/config'].reject();
    await store.dispatch('data/setSettings', previousSettings);
    store.commit('setAppearancePreview', null);
  });

  it('previews a draft without saving and rolls back when the dialog closes', async () => {
    await wrapper.get('input[value="ocean"]').setValue(true);
    await wrapper.get('input[value="light"]').setValue(true);
    expect(store.state.appearancePreview).toEqual({ colorPalette: 'ocean', colorTheme: 'light' });
    expect(store.getters['data/settings']).toBe('# Keep me\nfontSizeFactor: 1.2\n');
    wrapper.unmount();
    expect(store.state.appearancePreview).toBeNull();
  });

  it('saves the selected palette and theme while retaining other preferences', async () => {
    await wrapper.get('input[value="clay"]').setValue(true);
    await wrapper.get('input[value="light"]').setValue(true);
    await wrapper.get('.button--resolve').trigger('click');
    await flushPromises();
    expect(yaml.load(store.getters['data/settings'])).toEqual({
      colorPalette: 'clay', colorTheme: 'light', fontSizeFactor: 1.2,
    });
    expect(store.getters['data/settings']).toContain('# Keep me');
  });

  it('does not apply invalid advanced YAML to the live preview', async () => {
    await wrapper.get('input[value="lavender"]').setValue(true);
    wrapper.vm.setCustomSettings('colorPalette: [');
    await wrapper.vm.$nextTick();
    expect(store.state.appearancePreview.colorPalette).toBe('lavender');
    expect(wrapper.get('.button--resolve').element.disabled).toBe(true);
    expect(store.getters['data/settings']).toBe('# Keep me\nfontSizeFactor: 1.2\n');
  });
});
