import { html } from '../utils.js';
import { t } from '../i18n.js';
import { demoBanner, emptyState, bandBadge, categoryBadge } from '../ui.js';
import { spectrumChart, congestionChart } from '../charts.js';
import { BANDS, DOMAINS } from '../channel-engine.js';
import { scoreBand } from '../recommendation-engine.js';
import { analysisOptions } from '../settings.js';

export function render({ main, analysis, scan, settings }) {
  if (!scan) { main.innerHTML = String(emptyState()); return; }
  const options = analysisOptions(settings);
  main.innerHTML = String(html`
    ${demoBanner(scan)}
    <p class="note">${t('regDomain')}: <strong>${DOMAINS[settings.domain].name}</strong> · ${t('targetWidth')}: ${settings.width} MHz. ${t('wide40')}</p>
    ${BANDS.map((band) => {
      const scores = scoreBand(analysis.networks, band, options);
      const best = analysis.recommendations[band].best?.channel;
      return html`<section class="card">
        <div class="card-head"><h2>${band} GHz</h2>${bandBadge(band)}</div>
        <h3>${t('channelMap')}</h3>
        ${spectrumChart(analysis.networks, band, { domain: settings.domain, custom: settings.custom, label: `${t('channelMap')} ${band} GHz`, hidden: t('hidden') })}
        ${analysis.recommendations[band].detected ? '' : html`<p class="note">${t('noApBand')}</p>`}
        ${scores.length ? html`<h3>${t('congestion')}</h3>
        ${congestionChart(scores, best, { label: `${t('congestion')} ${band} GHz` })}
        <details><summary>${t('channelAnalysis')}</summary><div class="table-scroll"><table class="plain">
          <thead><tr>${['channel', 'aps', 'sameChannel', 'overlapping', 'score', 'rating'].map((k) => html`<th scope="col">${t(k)}</th>`)}</tr></thead>
          <tbody>${scores.map((s) => html`<tr><th scope="row">${s.channel}${s.dfs ? ' (DFS)' : ''}</th><td>${s.aps}</td><td>${s.sameChannel}</td><td>${s.adjacent}</td><td>${s.score}</td><td>${categoryBadge(s.category)}</td></tr>`)}</tbody>
        </table></div></details>` : html`<p>${t('noChannelWidth')}</p>`}
      </section>`;
    })}
    <p class="note">${t('noteHeuristic')} ${analysis.estimated.width ? t('noteWidth') : ''}</p>`);
}
