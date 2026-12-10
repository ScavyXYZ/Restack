<template>
  <modal-inner class="modal__inner-1--settings" aria-label="Settings">
    <div class="modal__content">
      <div class="tabs flex flex--row" role="tablist" aria-label="Settings sections">
        <tab :active="tab === 'appearance'" @click="tab = 'appearance'">
          Appearance
        </tab>
        <tab :active="tab === 'custom'" aria-label="Custom settings" @click="tab = 'custom'">
          Advanced
        </tab>
        <tab :active="tab === 'default'" aria-label="Default settings" @click="tab = 'default'">
          Defaults
        </tab>
      </div>
      <div v-if="tab === 'appearance'" class="appearance-settings" role="tabpanel" aria-label="Appearance">
        <fieldset class="appearance-fieldset" :disabled="Boolean(error)">
          <legend>Theme</legend>
          <div class="theme-options">
            <label v-for="theme in themes" :key="theme.id" class="theme-choice" :class="{'appearance-choice--selected': draftAppearance.colorTheme === theme.id}">
              <svg class="appearance-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <g v-if="theme.id === 'light'"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></g>
                <path v-else d="M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z" />
              </svg>
              <span>{{theme.name}}</span>
              <input type="radio" name="color-theme" :value="theme.id" :checked="draftAppearance.colorTheme === theme.id" @change="selectAppearance('colorTheme', theme.id)">
            </label>
          </div>
        </fieldset>
        <fieldset class="appearance-fieldset" :disabled="Boolean(error)">
          <legend>Color palette</legend>
          <div class="palette-options">
            <label v-for="palette in palettes" :key="palette.id" class="palette-choice" :class="{'appearance-choice--selected': draftAppearance.colorPalette === palette.id}">
              <span class="palette-swatches" aria-hidden="true"><i :style="{background: palette[draftAppearance.colorTheme].surface}" /><i :style="{background: palette[draftAppearance.colorTheme].muted}" /><i :style="{background: palette[draftAppearance.colorTheme].action}" /></span>
              <span>{{palette.name}}</span>
              <input type="radio" name="color-palette" :value="palette.id" :checked="draftAppearance.colorPalette === palette.id" @change="selectAppearance('colorPalette', palette.id)">
            </label>
          </div>
        </fieldset>
        <p class="appearance-hint">Preview your changes here. Choose OK to save them in this browser.</p>
      </div>
      <div class="form-entry" v-if="tab === 'custom'" role="tabpanel" aria-label="Custom settings">
        <label class="form-entry__label">YAML</label>
        <div class="form-entry__field form-entry__field--code-editor">
          <code-editor lang="yaml" :value="customSettings" key="custom-settings" @changed="setCustomSettings"></code-editor>
        </div>
      </div>
      <div class="form-entry" v-else-if="tab === 'default'" role="tabpanel" aria-label="Default settings">
        <label class="form-entry__label">YAML</label>
        <div class="form-entry__field form-entry__field--code-editor">
          <code-editor lang="yaml" :value="defaultSettings" key="default-settings" disabled="true"></code-editor>
        </div>
      </div>
      <div class="modal__error modal__error--settings" role="alert">{{error}}</div>
    </div>
    <div class="modal__button-bar">
      <button class="button" @click="config.reject()">Cancel</button>
      <button class="button button--resolve" :disabled="Boolean(error)" @click="resolve">Ok</button>
    </div>
  </modal-inner>
</template>

<script>
import { mapGetters } from 'vuex';
import ModalInner from './common/ModalInner';
import Tab from './common/Tab';
import CodeEditor from '../CodeEditor';
import defaultSettings from '../../data/defaults/defaultSettings.yml';
import store from '../../store';
import { colorPalettes } from '../../data/colorPalettes';
import { readAppearanceSettings, updateAppearanceSetting } from '../../libs/appearanceSettings';

const emptySettings = `# Add your custom settings here to override the
# default settings.
`;

export default {
  components: {
    ModalInner,
    Tab,
    CodeEditor,
  },
  data: () => ({
    tab: 'appearance',
    defaultSettings,
    customSettings: null,
    error: null,
    palettes: colorPalettes,
    themes: [{ id: 'light', name: 'Light' }, { id: 'dark', name: 'Dark' }],
    draftAppearance: { colorTheme: 'dark', colorPalette: 'graphite' },
  }),
  computed: {
    ...mapGetters('modal', [
      'config',
    ]),
    strippedCustomSettings() {
      return this.customSettings === emptySettings ? '\n' : this.customSettings.replace(/\t/g, '  ');
    },
  },
  created() {
    const settings = store.getters['data/settings'];
    this.setCustomSettings(settings === '\n' ? emptySettings : settings);
  },
  beforeUnmount() {
    store.commit('setAppearancePreview', null);
  },
  methods: {
    selectAppearance(key, value) {
      if (this.error) return;
      this.setCustomSettings(updateAppearanceSetting(this.strippedCustomSettings, key, value));
    },
    setCustomSettings(value) {
      this.customSettings = value;
      try {
        this.draftAppearance = readAppearanceSettings(this.strippedCustomSettings);
        store.commit('setAppearancePreview', { ...this.draftAppearance });
        this.error = null;
      } catch (e) {
        this.error = e.message;
      }
    },
    async resolve() {
      if (!this.error) {
        const settings = this.strippedCustomSettings;
        await store.dispatch('data/setSettings', settings);
        this.config.resolve(settings);
      }
    },
  },
};
</script>

<style lang="scss">
@import '../../styles/variables.scss';

.modal__inner-1.modal__inner-1--settings {
  max-width: 560px;
  min-width: 0;
}

.modal__inner-1--settings .modal__inner-2 {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
  margin: 12px 10px;
  padding: 44px 32px 24px;
}

.modal__inner-1--settings .modal__content {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}

.modal__inner-1--settings .tabs {
  position: sticky;
  z-index: 1;
  top: 0;
  background: #f8f8f8;
}

.modal__inner-1--settings .modal__button-bar {
  flex: 0 0 auto;
  margin-top: 1rem;
}

.modal__inner-1--settings :focus-visible {
  outline: 3px solid var(--glass-accent, #1281d4);
  outline-offset: 2px;
}

.modal__error--settings {
  white-space: pre-wrap;
  font-family: $font-family-monospace;
  font-size: $font-size-monospace;
}

.appearance-settings { padding: 24px 0 4px; }
.appearance-fieldset { margin: 0 0 24px; padding: 0; border: 0; min-width: 0; }
.appearance-fieldset legend { margin-bottom: 10px; padding: 0; font-size: 14px; font-weight: 550; }
.theme-options, .palette-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.theme-choice, .palette-choice { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 10px 12px; border: 1px solid var(--glass-line); border-radius: 8px; font-size: 14px; cursor: pointer; }
.theme-choice:hover, .palette-choice:hover { background: var(--glass-hover); }
.appearance-choice--selected { border-color: var(--glass-accent); background: var(--glass-hover); }
.theme-choice input, .palette-choice input { flex: none; margin-left: auto; accent-color: var(--glass-accent); }
.appearance-icon { width: 18px; height: 18px; flex: none; }
.palette-swatches { display: flex; width: 36px; height: 22px; border: 1px solid var(--glass-line); border-radius: 4px; overflow: hidden; flex: none; }
.palette-swatches i { flex: 1; }
.appearance-hint { color: var(--glass-muted); font-size: 12px; line-height: 1.6; margin: 0; }
.appearance-fieldset:disabled label { cursor: not-allowed; opacity: .6; }

@media (max-width: 480px) {
  .modal__inner-1--settings .modal__inner-2 {
    padding: 44px 20px 20px;
  }
}
</style>
