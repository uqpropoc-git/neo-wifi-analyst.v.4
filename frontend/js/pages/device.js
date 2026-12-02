import { html } from '../utils.js';
import { t, getLanguage } from '../i18n.js';
import { kvList } from '../ui.js';
import { getDeviceInfo, getDeviceId } from '../device.js';

export async function render({ main, scan }) {
  const d = getDeviceInfo();
  const adapter = scan?.device;
  main.innerHTML = String(html`
    <section class="card"><h2>${t('nav_device')}</h2>
      ${kvList([
        [t('browser'), d.browser], [t('os'), d.os], [t('deviceType'), d.deviceType], [t('screenSize'), d.screen],
        [t('userAgent'), d.userAgent], [t('connectionType'), d.connectionType], [t('effectiveType'), d.effectiveType],
        [t('downlink'), d.downlink], [t('rtt'), d.rtt], [t('online'), t(d.online ? 'onlineYes' : 'onlineNo')],
        [t('languageLabel'), d.language || getLanguage()], ['Device ID', await getDeviceId()],
      ])}
      <p class="note">${t('privacyNote')}</p></section>
    <section class="card"><h2>${t('scannerDevice')}</h2>
      ${kvList([['Model', adapter?.model], ['Android', adapter?.androidVersion], ['Wi-Fi 5 GHz', adapter?.supports5], ['Wi-Fi 6 GHz', adapter?.supports6],
        [t('os'), adapter?.os], [t('source'), scan ? t(`source_${scan.source}`) : null]])}
    </section>`);
}
