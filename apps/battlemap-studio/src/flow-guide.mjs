// Rasterize one directional stroke in image pixels. Each wet texel takes its
// heading from the closest point on this stroke, including at tight switchbacks.
export function flowGuidePixels(guide, width, height) {
  if (guide.kind === 'shore' || guide.strength === 0) return null;
  const path = [];
  let left = width, top = height, right = 0, bottom = 0;
  for (const [u, v] of guide.points) {
    const x = u * width, y = v * height, prior = path.at(-1);
    const length = prior ? Math.hypot(x - prior.x, y - prior.y) : 0;
    if (prior && length < .025) continue;
    path.push({x, y, s:(prior?.s ?? 0) + length});
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (path.length < 2) return null;
  const brush = Math.max(10, Math.min(width, height) * .17);
  const reach = .73 * brush, core = .29 * brush;
  left = Math.max(0, Math.floor(left - reach)); right = Math.min(width, Math.ceil(right + reach));
  top = Math.max(0, Math.floor(top - reach)); bottom = Math.min(height, Math.ceil(bottom + reach));
  const w = right - left, h = bottom - top;
  const distances = new Float32Array(w*h).fill(Infinity);
  const nearest = new Uint16Array(w*h);
  const arcs = new Float32Array(w*h);
  for (let segment = 0; segment < path.length-1; segment++) {
    const a = path[segment], b = path[segment+1], dx = b.x-a.x, dy = b.y-a.y;
    const length = b.s-a.s, invLengthSquared = 1/(length*length);
    const y0 = Math.max(top, Math.floor(Math.min(a.y,b.y)-reach));
    const y1 = Math.min(bottom, Math.ceil(Math.max(a.y,b.y)+reach));
    for (let y = y0; y < y1; y++) {
      const py = y+.5-a.y;
      // Clip diagonal segments to the part of the row within their radius.
      const t0 = dy ? (py-reach)/dy : 0, t1 = dy ? (py+reach)/dy : 1;
      const low = Math.max(0, Math.min(t0,t1)), high = Math.min(1, Math.max(t0,t1));
      if (low > high) continue;
      const xa = a.x+low*dx, xb = a.x+high*dx;
      const x0 = Math.max(left, Math.floor(Math.min(xa,xb)-reach));
      const x1 = Math.min(right, Math.ceil(Math.max(xa,xb)+reach));
      let i = (y-top)*w + x0-left;
      for (let x = x0; x < x1; x++, i++) {
        const px = x+.5-a.x;
        const t = Math.min(1, Math.max(0,(px*dx+py*dy)*invLengthSquared));
        const ex = px-t*dx, ey = py-t*dy, d2 = ex*ex+ey*ey;
        if (d2 < reach*reach && d2 <= distances[i]) {
          distances[i] = d2; arcs[i] = a.s + t*length; nearest[i] = segment;
        }
      }
    }
  }

  const pixels = new Uint8ClampedArray(w*h*4);
  const total = path.at(-1).s, smoothLength = Math.max(1.5, brush*.065);
  const strength = guide.strength ?? 1;
  for (let i = 0; i < distances.length; i++) {
    if (distances[i] === Infinity) continue;
    const segment = nearest[i], s = arcs[i];
    // A fixed arc-length secant rounds each turn identically for dense tablet
    // events and sparse hand-authored polylines. Straight reaches stay straight.
    const s0 = Math.max(0,s-smoothLength), s1 = Math.min(total,s+smoothLength);
    let back = segment, front = segment;
    while (back>0 && path[back].s>s0) back--;
    while (front<path.length-2 && path[front+1].s<s1) front++;
    const a = path[back], b = path[back+1], c = path[front], d = path[front+1];
    const t0 = (s0-a.s)/(b.s-a.s), t1 = (s1-c.s)/(d.s-c.s);
    let vx = c.x+t1*(d.x-c.x)-(a.x+t0*(b.x-a.x));
    let vy = c.y+t1*(d.y-c.y)-(a.y+t0*(b.y-a.y));
    let magnitude = Math.hypot(vx,vy);
    if (magnitude < .001) { // A guide retracing itself at a cusp.
      vx=path[segment+1].x-path[segment].x; vy=path[segment+1].y-path[segment].y;
      magnitude=path[segment+1].s-path[segment].s;
    }
    const fade = Math.max(0, (Math.sqrt(distances[i])-core)/(reach-core));
    pixels[4*i] = Math.round(127.5 * (1+vx/magnitude));
    pixels[4*i+1] = Math.round(127.5 * (1+vy/magnitude));
    pixels[4*i+3] = Math.round(255 * strength * (1-fade*fade*(3-2*fade)));
  }
  return {x:left, y:top, width:w, height:h, pixels};
}
