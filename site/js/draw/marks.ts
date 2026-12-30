// The type everything out there is printed with: eight marks, each at 24 angles and in
// eight weights, on one sheet. The shaders know the marks by their place in this list.
export const MARKS = ['DASH', 'DOT', 'TILDE', 'EQUALS', 'BRACKET', 'GLINT', 'DISC', 'WING'] as const;
export const TURNS = 24,
  WEIGHTS = 8,
  TILE = 32;

const written = { TILDE: '~', EQUALS: '=', GLINT: '*' };
function draw(ctx: CanvasRenderingContext2D, mark: (typeof MARKS)[number], u: number) {
  ctx.beginPath();
  if (mark === 'TILDE' || mark === 'EQUALS' || mark === 'GLINT') {
    const text = written[mark],
      { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText(text);
    ctx.scale(0.01, 0.01);
    ctx.scale(
      (mark === 'GLINT' ? 1 : 1.3) * (0.77 + 0.34 * u),
      Math.min(1.3, 74 / (up + down)) * (0.7 + 0.36 * u),
    );
    ctx.fillText(text, 0, (up - down) / 2);
    if (u > 0) {
      ctx.lineWidth = u * 10;
      ctx.strokeText(text, 0, (up - down) / 2);
    }
  } else if (mark === 'BRACKET') {
    ctx.moveTo(-0.335, 0.085);
    ctx.quadraticCurveTo(0, -0.235, 0.335, 0.085);
    ctx.lineWidth = 0.086 + 0.27 * u;
    ctx.stroke();
  } else if (mark === 'WING') {
    const rise = 0.23 - u * 0.09;
    ctx.scale(0.7 + 0.3 * u, 0.68 + 0.32 * u);
    ctx.moveTo(-0.49, -rise);
    ctx.quadraticCurveTo(-0.21, -rise - 0.15, 0, 0.018);
    ctx.quadraticCurveTo(0.21, -rise - 0.15, 0.49, -rise);
    ctx.quadraticCurveTo(0.22, 0.04, 0, 0.16 + 0.21 * u);
    ctx.quadraticCurveTo(-0.22, 0.04, -0.49, -rise);
    ctx.fill();
  } else {
    const [rx, ry] = {
      DASH: [0.27 + u * 0.21, 0.055 + u * 0.326],
      DOT: [0.08 + u * 0.3, 0.09 + u * 0.285],
      DISC: [0.48, 0.275 + u * 0.2],
    }[mark];
    ctx.ellipse(0, 0, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
}
// How much ink there is at every point of the sheet, from 0 to 255.
export function sheet() {
  const canvas = Object.assign(document.createElement('canvas'), {
      width: TILE * TURNS,
      height: TILE * WEIGHTS * MARKS.length,
    }),
    ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.font = 'bold 107px Plex, monospace';
  ctx.textAlign = 'center';
  MARKS.forEach((mark, m) => {
    for (let a = 0; a < TURNS; a++)
      for (let w = 0; w < WEIGHTS; w++) {
        ctx.save();
        ctx.translate((a + 0.5) * TILE, (m * WEIGHTS + w + 0.5) * TILE);
        ctx.scale(TILE, TILE);
        ctx.rotate((Math.PI * a) / TURNS);
        draw(ctx, mark, w / (WEIGHTS - 1));
        ctx.restore();
      }
  });
  const { data, width: w, height: h } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  // Pair neighbouring weights so each angle takes one lookup. Repeat the last
  // scanline at the edge, just as the texture sampler does.
  const ink = new Uint8Array(w * h * 2);
  for (let y = 0; y < h; y++) {
    const next = Math.min(y + TILE, h - 1) * w;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      ink[i * 2] = data[4 * i + 3];
      ink[i * 2 + 1] = data[(next + x) * 4 + 3];
    }
  }
  return { w, h, data: ink };
}
