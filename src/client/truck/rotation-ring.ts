import { ROTATE_STEP, type Editor } from './editor';
import { meta, type Vec } from './core';
import { angularDelta, rotationDegrees, snapRotation } from './rotation-math';
import { playTurn } from './sound';

type Options = {
  editor: Editor;
  toClient: (point: Vec) => Vec;
  active: () => boolean;
};

/** A screen-space ring with a generous touch target and a fixed world-space pivot. */
export function createRotationRing({ editor, toClient, active }: Options) {
  const stage = document.getElementById('stage');
  if (!stage) throw new Error('Missing truck stage.');
  const host = document.createElement('div');
  host.className = 'rotation-tool';
  host.hidden = true;
  host.innerHTML = `<svg class="rotation-ring" aria-label="Item rotation">
    <circle class="rotation-edge" />
    <circle class="rotation-track" />
    <line class="rotation-arm" />
    <circle class="rotation-knob" r="6" />
    <circle class="rotation-hit" role="slider" tabindex="0" aria-label="Rotate selected item"
      aria-valuemin="0" aria-valuemax="359" aria-valuenow="0" aria-orientation="horizontal"
      aria-describedby="rotation-help" />
    <text class="rotation-angle" text-anchor="middle"></text>
  </svg>
  <span id="rotation-help" class="visually-hidden">Drag around the ring to rotate. Arrow keys turn one degree, Shift and arrows turn fifteen degrees, Home resets the angle. Escape cancels.</span>`;
  stage.append(host);
  const circles = [...host.querySelectorAll('circle:not(.rotation-knob)')];
  const hit = host.querySelector<SVGCircleElement>('.rotation-hit')!;
  const knob = host.querySelector<SVGCircleElement>('.rotation-knob')!;
  const arm = host.querySelector<SVGLineElement>('.rotation-arm')!;
  const label = host.querySelector<SVGTextElement>('.rotation-angle')!;
  let snapping = false;
  let drag: { pointer: number; center: Vec; last: number; angle: number } | null = null;

  const canRotate = () => active() && !!editor.selected && !meta(editor.selected).animal;
  const cancel = () => {
    const held = drag;
    drag = null;
    if (held) {
      editor.cancel();
      if (hit.hasPointerCapture(held.pointer)) hit.releasePointerCapture(held.pointer);
    }
  };
  const update = () => {
    const b = editor.selected;
    const visible = canRotate();
    if (!visible || !b) {
      cancel();
      host.hidden = true;
      return;
    }
    host.hidden = false;
    const box = stage.getBoundingClientRect();
    const center = toClient(b.position);
    const x = center.x - box.left - stage.clientLeft, y = center.y - box.top - stage.clientTop;
    const worldRadius = Math.max(0, ...(b.vertices ?? []).map((v) => Math.hypot(v.x - b.position.x, v.y - b.position.y)));
    const edge = toClient({ x: b.position.x + worldRadius, y: b.position.y });
    const radius = Math.max(42, Math.min(Math.abs(edge.x - center.x) + 18, Math.min(stage.clientWidth, stage.clientHeight) * 0.38, 150));
    for (const circle of circles) {
      circle.setAttribute('cx', String(x)); circle.setAttribute('cy', String(y)); circle.setAttribute('r', String(radius));
    }
    const ex = x + Math.cos(b.angle) * radius, ey = y + Math.sin(b.angle) * radius;
    arm.setAttribute('x1', String(x)); arm.setAttribute('y1', String(y));
    arm.setAttribute('x2', String(ex)); arm.setAttribute('y2', String(ey));
    knob.setAttribute('cx', String(ex)); knob.setAttribute('cy', String(ey));
    const degrees = rotationDegrees(b.angle);
    hit.setAttribute('aria-valuenow', String(degrees));
    hit.setAttribute('aria-valuetext', degrees + ' degrees' + (snapping ? ', snapping to fifteen degrees' : ''));
    label.textContent = degrees + '°';
    label.setAttribute('x', String(Math.max(28, Math.min(box.width - 28, x))));
    label.setAttribute('y', String(Math.max(24, Math.min(box.height - 12, y + radius + 24))));
    host.classList.toggle('invalid', !!editor.held && !editor.fits(b));
  };
  hit.onpointerdown = (event) => {
    if (event.button === 2) { event.preventDefault(); cancel(); return; }
    if (event.button !== 0 || drag || !canRotate() || !editor.beginRotation()) return;
    event.preventDefault(); event.stopPropagation();
    hit.focus({ preventScroll: true });
    const b = editor.selected!;
    const center = toClient(b.position);
    drag = { pointer: event.pointerId, center, last: Math.atan2(event.clientY - center.y, event.clientX - center.x), angle: b.angle };
    hit.setPointerCapture(event.pointerId);
  };
  hit.onpointermove = (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const next = Math.atan2(event.clientY - drag.center.y, event.clientX - drag.center.x);
    // The ring clicks once for each fifteen degrees it passes, like the R and Q keys.
    const before = Math.round(drag.angle / ROTATE_STEP);
    drag.angle += angularDelta(drag.last, next);
    drag.last = next;
    if (Math.round(drag.angle / ROTATE_STEP) !== before) playTurn();
    editor.setRotation(snapRotation(drag.angle, snapping));
    update();
  };
  hit.onpointerup = (event) => {
    if (!drag || event.pointerId !== drag.pointer || event.button !== 0) return;
    const pointer = drag.pointer;
    drag = null;
    editor.endRotation();
    if (hit.hasPointerCapture(pointer)) hit.releasePointerCapture(pointer);
    update();
  };
  hit.onpointercancel = hit.onlostpointercapture = () => cancel();
  host.oncontextmenu = (event) => { event.preventDefault(); cancel(); };
  hit.onkeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      cancel(); editor.cancel(); update();
      document.querySelector<HTMLCanvasElement>('#game-container canvas')?.focus({ preventScroll: true });
      return;
    }
    const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : 0;
    if (!direction && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault(); event.stopPropagation();
    if (drag || !editor.beginRotation()) return;
    const angle = event.key === 'Home' ? 0 : event.key === 'End' ? Math.PI * 359 / 180 : editor.selected!.angle + direction * Math.PI / (event.shiftKey || snapping ? 12 : 180);
    editor.setRotation(angle); editor.endRotation(); playTurn(); update();
  };
  window.addEventListener('blur', cancel);
  return {
    update,
    cancel,
    get snapping() { return snapping; },
    toggleSnap() { snapping = !snapping; update(); return snapping; },
    dispose() { cancel(); window.removeEventListener('blur', cancel); host.remove(); },
  };
}
