/**
 * The picture that goes with a comment: the truck as it was packed and as it reached the depot,
 * side by side in white frames like the result card's prints, under the level and the score.
 * It is drawn from the two photos the drive already takes, and comes out as a JPEG data URL
 * small enough to post (about 1200 pixels wide).
 */

const INK = '#17132b';
const FONT = 'ui-rounded, "SF Pro Rounded", Nunito, "Segoe UI", system-ui, sans-serif';

function load(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function sharePhoto(o: { before: string | null; after: string | null; title: string; line: string }): Promise<string | null> {
  const shots = (
    await Promise.all(
      [
        [o.before, 'START'],
        [o.after, 'FINISH'],
      ].map(async ([url, label]) => (url ? { img: await load(url), label: label ?? '' } : null))
    )
  ).flatMap((s) => (s?.img ? [{ img: s.img, label: s.label }] : []));
  if (!shots.length) return null;

  const W = 1200;
  const gap = 36;
  const frame = 16;
  const top = 130;
  const slot = (W - gap * (shots.length + 1)) / shots.length;
  // Every print the same height, as high as the widest one allows.
  const h = Math.min(460, ...shots.map((s) => ((slot - frame * 2) * s.img.height) / s.img.width));
  const H = Math.round(top + h + frame * 2 + 70);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#cfeef8';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#a9d6a0';
  ctx.fillRect(0, H - 60, W, 60);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(o.title, W / 2, 60, W - 60);
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(o.line, W / 2, 104, W - 60);

  shots.forEach((s, i) => {
    const w = (h * s.img.width) / s.img.height;
    const cx = gap + slot * i + gap * i + slot / 2;
    const x = cx - w / 2 - frame;
    // A print, tilted a little either way.
    ctx.save();
    ctx.translate(cx, top + h / 2 + frame);
    ctx.rotate((i % 2 ? 1 : -1) * 0.015 * (shots.length > 1 ? 1 : 0));
    ctx.translate(-cx, -(top + h / 2 + frame));
    ctx.fillStyle = 'rgba(23,19,43,0.18)';
    ctx.fillRect(x + 6, top + 8, w + frame * 2, h + frame * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, top, w + frame * 2, h + frame * 2);
    ctx.drawImage(s.img, x + frame, top + frame, w, h);
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(s.label, cx, H - 22);
  });
  return canvas.toDataURL('image/jpeg', 0.85);
}
