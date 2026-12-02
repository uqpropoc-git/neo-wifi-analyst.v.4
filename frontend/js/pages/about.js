import { html } from '../utils.js';
import { t } from '../i18n.js';

export function render({ main }) {
  main.innerHTML = String(html`
    <section class="card about"><img src="assets/icons/icon.svg" alt="Logo NEO WiFi Analyst" width="72" height="72">
      <h2>NEO WiFi Analyst</h2><p>${t('tagline')}</p><p>${t('aboutBody')}</p></section>
    <section class="card"><h2>${t('limitations')}</h2><ul><li>${t('limit1')}</li><li>${t('limit2')}</li><li>${t('noteHeuristic')}</li><li>${t('noteIndoor')}</li></ul></section>`);
}
