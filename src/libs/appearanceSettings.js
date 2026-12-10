import yaml from 'js-yaml';
import { colorPalettes } from '../data/colorPalettes';

export const readAppearanceSettings = (source) => {
  const settings = yaml.load(source) ?? {};
  if (typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('Settings must be a YAML mapping.');
  }
  const colorTheme = settings.colorTheme ?? 'dark';
  const colorPalette = settings.colorPalette ?? 'graphite';
  if (!['light', 'dark'].includes(colorTheme)) {
    throw new Error('Choose a light or dark color theme.');
  }
  if (!colorPalettes.some(item => item.id === colorPalette)) {
    throw new Error('Choose Sage, Ocean, Clay, Lavender, or Graphite.');
  }
  return { colorTheme, colorPalette };
};

// Preserve ordinary YAML, comments, and unrelated preferences when using the picker.
export const updateAppearanceSetting = (source, key, value) => {
  if (!['colorTheme', 'colorPalette'].includes(key)) throw new Error('Unknown appearance setting.');
  const settings = yaml.load(source) ?? {};
  readAppearanceSettings(source);
  const pattern = new RegExp(`^${key}[ \\t]*:[^\\r\\n]*`, 'm');
  let updated;
  if (pattern.test(source)) {
    updated = source.replace(pattern, (line) => {
      const comment = line.match(/\s+#.*$/)?.[0] || '';
      return `${key}: ${value}${comment}`;
    });
  } else if (Object.prototype.hasOwnProperty.call(settings, key)) {
    // Quoted/complex YAML keys cannot be safely edited with a line replacement.
    updated = yaml.dump({ ...settings, [key]: value });
  } else {
    updated = `${source.trimEnd()}\n${key}: ${value}\n`;
  }
  readAppearanceSettings(updated);
  return updated;
};
