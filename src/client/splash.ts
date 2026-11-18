import { requestExpandedMode } from '@devvit/web/client';

const start = document.getElementById('start-button');

start?.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});
