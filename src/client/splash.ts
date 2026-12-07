import { requestExpandedMode } from '@devvit/web/client';
import { requestOpeningMenu, requestTutorial } from './truck/storage';
import { startHomeWorld } from './home-world';

/** Native anchors keep the static web build working; Reddit opens the expanded game. */
function opens(id: string, ask?: () => void): void {
  document.getElementById(id)?.addEventListener('click', (e) => {
    ask?.();
    if (!('devvit' in globalThis)) return;
    e.preventDefault();
    requestExpandedMode(e, 'game');
  });
}
opens('start');
opens('levels', () => requestOpeningMenu('all'));
opens('tutorial', requestTutorial);

const approvedLogo = new URL('./art/approved-truck-logo.webp', import.meta.url).href;
document.querySelectorAll<SVGImageElement>('.wheel-art').forEach(image => image.setAttribute('href', approvedLogo));

const world = document.getElementById('home-world');
const logo = document.querySelector<HTMLElement>('.logo');
if (world && logo) {
  const stop = startHomeWorld(world, logo);
  window.addEventListener('pagehide', (event) => { if (!event.persisted) stop(); });
}
