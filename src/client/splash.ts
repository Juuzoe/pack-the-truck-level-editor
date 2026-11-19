import { requestExpandedMode } from '@devvit/web/client';
import { JOBS, describeJob, jobAt } from '../shared/levels';

/** Today's truck is delivery 1 for now. A daily rotation would choose it here. */
const TODAY = 0;

function fill(id: string, text: string): void {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
}

const job = jobAt(TODAY);
fill('today-name', job.name);
fill('today-details', describeJob(job));
fill('delivery-count', String(JOBS.length));

// In the Reddit post the game opens as the post's full-screen view. Anywhere else the button is
// an ordinary link to the game page.
document.getElementById('start')?.addEventListener('click', (e) => {
  if (!('devvit' in globalThis)) return;
  e.preventDefault();
  requestExpandedMode(e, 'game');
});
