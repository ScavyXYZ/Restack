const tones = (values, mode) => {
  const [canvas, surface, preview, chrome, text, muted, selected, accent,
    action, onAction, actionHover] = values;
  return {
    canvas, surface, preview, chrome: `${chrome}f5`, floating: chrome, text, muted,
    line: `${muted}33`, highlight: '#ffffff14', hover: `${accent}14`, selected,
    accent, action, 'on-action': onAction, 'action-hover': actionHover,
    shadow: '0 12px 32px #00000024',
    danger: mode === 'light' ? '#b42318' : '#ffb4ab',
  };
};

const palette = (id, name, light, dark) => ({
  id, name, light: tones(light, 'light'), dark: tones(dark, 'dark'),
});

export const colorPalettes = [
  palette('sage', 'Sage',
    ['#e9ede7', '#f7f9f4', '#f0f4ed', '#edf1e9', '#2b3930', '#536558', '#dce6d7', '#45664a', '#45664a', '#ffffff', '#36543b'],
    ['#151b19', '#19211e', '#1d2722', '#222e28', '#e4eae3', '#afbbb0', '#324439', '#acc4a5', '#bfd0b5', '#243127', '#d0dfc7']),
  palette('ocean', 'Ocean',
    ['#edf1f5', '#f8fafc', '#f0f4f8', '#e9eff5', '#283a4b', '#52677d', '#dae7f2', '#34678c', '#34678c', '#ffffff', '#285573'],
    ['#141b22', '#19232d', '#1e2a36', '#202e3c', '#e4edf5', '#afbfce', '#30485c', '#a7c9e5', '#b6d4eb', '#203447', '#cce2f3']),
  palette('clay', 'Clay',
    ['#f1ece8', '#fbf8f5', '#f6efea', '#eee5de', '#44362f', '#756053', '#eaddd2', '#8a5138', '#8a5138', '#ffffff', '#73432e'],
    ['#211a17', '#28201c', '#302620', '#342921', '#f0e7de', '#c5b0a1', '#513c2e', '#d8b598', '#e2c4a8', '#39271d', '#efd8c2']),
  palette('lavender', 'Lavender',
    ['#eeedf4', '#faf9fc', '#f3f1f7', '#e9e6f0', '#3a344d', '#6a607b', '#e1dced', '#6d528f', '#6d528f', '#ffffff', '#5a4278'],
    ['#1a1820', '#211e2a', '#272332', '#2c2737', '#eae5f3', '#bcb0cd', '#423650', '#c1abd9', '#d0bce4', '#352841', '#e0d1ed']),
  palette('graphite', 'Graphite',
    ['#ededed', '#fafafa', '#f4f4f4', '#e9e9e9', '#303030', '#626262', '#dedede', '#525252', '#454545', '#ffffff', '#303030'],
    ['#171717', '#1e1e1e', '#242424', '#292929', '#e8e8e8', '#b6b6b6', '#3c3c3c', '#bdbdbd', '#d3d3d3', '#252525', '#e6e6e6']),
];

export const getColorPalette = id => colorPalettes.find(item => item.id === id) || colorPalettes.find(item => item.id === 'graphite');

export const paletteVariables = (id) => {
  const selected = getColorPalette(id);
  return Object.fromEntries(['light', 'dark'].flatMap(mode => (
    Object.entries(selected[mode]).map(([key, value]) => [`--palette-${mode}-${key}`, value])
  )));
};
