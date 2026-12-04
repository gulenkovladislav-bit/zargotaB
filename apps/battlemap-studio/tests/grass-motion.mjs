import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const geometry = JSON.parse(await readFile(new URL('../assets/demo-geometry.json', import.meta.url)));
const browser = await chromium.launch({
  headless: true, executablePath: process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
});
try {
  const page = await browser.newPage();
  await page.route('https://grass.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' });
    if (!/^\/(src\/[a-z-]+\.mjs|assets\/woodland\.webp)$/.test(pathname)) return route.abort();
    const body = await readFile(new URL('..' + pathname, import.meta.url));
    await route.fulfill({ contentType: pathname.endsWith('.webp') ? 'image/webp' : 'text/javascript', body });
  });
  await page.goto('https://grass.test/');
  const report = await page.evaluate(async geometry => {
    const { BattlemapRenderer } = await import('/src/renderer.mjs');
    const { createProject, createLayer } = await import('/src/model.mjs');
    const { createCanvas } = await import('/src/masks.mjs');
    const canvas = document.querySelector('canvas');
    const renderer = new BattlemapRenderer(canvas);
    const gl = renderer.gl;
    if (!gl) throw Error('Grass motion requires WebGL2');
    const frame = t => {
      renderer.render(t);
      const bytes = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return bytes;
    };
    const index = (x, y) => (canvas.width * (canvas.height - 1 - y) + x) * 4;
    function maxError(a, b, left, top, right, bottom) {
      let max = 0;
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const at = index(x, y);
        for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(a[at + k] - b[at + k]));
      }
      return max;
    }
    const width = 360, height = 240;
    renderer.resize(width, height);
    const drawing = createCanvas(width, height), paint = drawing.getContext('2d');
    paint.fillStyle = '#142a19'; paint.fillRect(0, 0, width, height);
    // One narrow, high-contrast source landmark extending from root to tip.
    paint.fillStyle = '#ecbe55'; paint.fillRect(175, 28, 6, 180);
    paint.fillStyle = '#df158f'; paint.fillRect(50, 118, 54, 11);
    const bitmap = createCanvas(width, height), selection = bitmap.getContext('2d');
    selection.fillStyle = 'white'; selection.fillRect(35, 26, 290, 184);
    const protect = { points: [[.12, .48], [.32, .48], [.32, .55], [.12, .55]], mode: 'erase', feather: 0 };
    const layer = createLayer('grass');
    const grass = { ...layer,
      mask: { raster: { id: 'mask', src: bitmap.toDataURL() }, strokes: [], polygons: [protect] },
      params: { ...layer.params, speed: .5, strength: 1, direction: 0, gust: .55 }
    };
    const scene = { ...createProject(), asset: { id: 'blade', width, height, src: drawing.toDataURL() }, layers: [], grid: { enabled: false } };
    await renderer.setProject(scene);
    const base = frame(0);
    await renderer.setProject({ ...scene, layers: [grass] });
    const sweeps = [[], [], []], rows = [49, 111, 198];
    let rootError = 0, flatError = 0, protectedError = 0;
    for (let step = 0; step < 21; step++) {
      const pixels = frame(step * .22);
      rows.forEach((y, i) => {
        let total = 0, mass = 0;
        for (let x = 145; x < 210; x++) {
          const value = Math.max(0, pixels[index(x, y)] - base[index(128, y)]);
          total += x * value; mass += value;
        }
        sweeps[i].push(total / mass);
      });
      rootError = Math.max(rootError, maxError(base, pixels, 40, 196, 320, 209));
      flatError = Math.max(flatError, maxError(base, pixels, 231, 46, 308, 201));
      protectedError = Math.max(protectedError, maxError(base, pixels, 0, 0, width, 21),
        maxError(base, pixels, 45, 116, 113, 132));
    }
    const travel = sweeps.map(values => Math.max(...values) - Math.min(...values));
    const moving = frame(44);
    await renderer.setProject({ ...scene, layers: [{ ...grass, params: { ...grass.params, speed: 0 } }] });
    const stoppedError = maxError(moving, frame(111), 0, 0, width, height);
    await renderer.setProject({ ...scene, layers: [{ ...grass, params: { ...grass.params, direction: 90 } }] });
    const verticalWind = frame(112);
    const sidewaysError = maxError(base, verticalWind, 147, 45, 210, 56);
    await renderer.setProject({ ...scene, layers: [{ ...grass, params: { ...grass.params, strength: 0 } }] });
    const zeroWindError = maxError(base, frame(114), 0, 0, width, height);
    const field = renderer.layers.get(grass.id).flowCanvas.getContext('2d');
    const heightAt = (x, y) => field.getImageData(x,y,1,1).data[0];
    const split = [heightAt(83, 113), heightAt(83, 122), heightAt(83, 137), heightAt(83, 207)];

    // Match an actual painted woodland feature against its static patch. This
    // fails for a light overlay over immobile stems even if RGB values change.
    renderer.resize(1672, 941);
    const woodland = { ...scene, asset: { id: 'wood', width: 1672, height: 941, src: '/assets/woodland.webp' } };
    await renderer.setProject(woodland);
    const source = frame(0);
    const demoGrass = { ...grass, mask: { raster:null, strokes:[], polygons: geometry.grassRegions.map(points => ({
      mode:'add', points, feather: geometry.grassFeather
    })) }, params: { ...grass.params, strength:.65 } };
    await renderer.setProject({ ...woodland, layers:[demoGrass] });
    // Sample interior root pixels across the sloping lower contour of the
    // first real clump. Restrict to positive heights to exclude bare ground.
    const rootField = renderer.layers.get(grass.id).flowCanvas;
    const { width: fw, height: fh } = rootField;
    const texels = rootField.getContext('2d').getImageData(0, 0, fw, fh).data;
    const rootPixels = [];
    for (let y = 282; y < 325; y++) for (let x = 515; x < 555; x++) {
      const i = 4 * (Math.floor((y + .5) * fh / 941) * fw + Math.floor((x + .5) * fw / 1672));
      if (texels[i] >= 6 && texels[i] <= 18 && texels[i + 3] === 255) rootPixels.push(index(x, y));
    }
    function matchTravel(pixels, cx, cy) {
      let bestShift = 0, bestError = Infinity;
      for (let shift = -19; shift <= 19; shift++) {
        let error = 0;
        for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 5; x <= cx + 5; x++) {
          const ai = index(x, y), bi = index(x + shift, y);
          for (let k = 0; k < 3; k++) error += Math.abs(source[ai + k] - pixels[bi + k]);
        }
        if (error < bestError) { bestError = error; bestShift = shift; }
      }
      return bestShift;
    }
    const featureTravel = [], reedTravel = [];
    let groundError = 0, woodlandRootError = 0;
    for (let step = 0; step < 14; step++) {
      const pixels = frame(step * .27);
      featureTravel.push(matchTravel(pixels, 508, 249));
      reedTravel.push(matchTravel(pixels, 1200, 244));
      groundError = Math.max(groundError, maxError(source, pixels, 515, 342, 558, 359));
      for (const i of rootPixels) for (let k = 0; k < 3; k++) {
        woodlandRootError = Math.max(woodlandRootError, Math.abs(source[i+k] - pixels[i+k]));
      }
    }
    const woodlandProfiles = {};
    for (const [profile,x,y] of [['meadow',508,249],['reeds',1200,244]]) {
      await renderer.setProject({ ...woodland, layers:[{
        ...demoGrass, params:{ ...demoGrass.params, profile }
      }] });
      const shifts = [];
      let stoneDelta = 0;
      for (let step = 0; step < 16; step++) {
        const pixels = frame(step*.23);
        shifts.push(matchTravel(pixels,x,y));
        stoneDelta = Math.max(stoneDelta,maxError(source,pixels,1233,296,1244,305));
      }
      woodlandProfiles[profile] = { min:Math.min(...shifts), max:Math.max(...shifts), stoneDelta };
    }
    // A different aspect ratio and irregular mask: a field running down a
    // portrait sheet with three independent, identifiable lines of pigment.
    // Inspect their positions directly; uniform light/alpha changes cannot
    // move a marker's intensity-weighted center.
    const pw = 250, ph = 400, stems = [78, 127, 176];
    const portrait = createCanvas(pw, ph), ink = portrait.getContext('2d');
    ink.fillStyle = '#1b2c27'; ink.fillRect(0, 0, pw, ph);
    ink.fillStyle = '#fab54e';
    for (const x of stems) ink.fillRect(x - 2, 19, 5, 345);
    const patch = { raster:null, strokes:[], polygons:[
      {mode:'add', points:[[.12,.07],[.58,.04],[.89,.19],[.87,.52],[.78,.91],[.18,.91],[.08,.58]], feather:.002},
      {mode:'erase', points:[[.25,.44],[.35,.44],[.35,.51],[.25,.51]], feather:0}
    ] };
    renderer.resize(pw, ph);
    const panel = { ...scene, asset:{id:'portrait',width:pw,height:ph,src:portrait.toDataURL()} };
    await renderer.setProject(panel);
    const painted = frame(0), profiles = {};
    function markerX(bytes, x, y) {
      let moment = 0, mass = 0;
      for (let col = x - 22; col <= x + 22; col++) {
        const signal = Math.max(0, bytes[index(col,y)] - 27);
        moment += col * signal; mass += signal;
      }
      return moment / mass;
    }
    const range = samples => Math.max(...samples) - Math.min(...samples);
    for (const profile of ['tall','meadow','reeds']) {
      await renderer.setProject({ ...panel, layers:[{
        ...grass, mask:patch, params:{...grass.params,profile}
      }] });
      const lower = stems.map(() => []), upper = [], middle = [], bottom = [];
      let cutout = 0, flat = 0;
      for (let i = 0; i < 100; i++) {
        const pixels = frame(i * .055);
        stems.forEach((x,j) => lower[j].push(markerX(pixels, x, 341) - x));
        upper.push(markerX(pixels, 127, 60) - 127);
        middle.push(markerX(pixels, 127, 162) - 127);
        bottom.push(markerX(pixels, 127, 363) - 127);
        cutout = Math.max(cutout, maxError(painted,pixels,65,178,84,202));
        flat = Math.max(flat, maxError(painted,pixels,102,207,108,270));
      }
      // Peak correlation occurs at positive lag if the upper stem follows
      // the mid-stem later in the same gust. Ignore the two series' amplitudes.
      function correlation(lag) {
        const tip = upper.slice(12 + lag, 87 + lag), mid = middle.slice(12,87);
        const mean = series => series.reduce((a,b)=>a+b,0) / series.length;
        const tipMean = mean(tip), midMean = mean(mid);
        let cov = 0, aa = 0, bb = 0;
        for (let i = 0; i < mid.length; i++) {
          const a = tip[i] - tipMean, b = mid[i] - midMean;
          cov += a*b; aa += a*a; bb += b*b;
        }
        return cov / Math.sqrt(Math.max(1e-8, aa*bb));
      }
      const lags = Array.from({length:19},(_,i)=>i-9);
      const lag = lags.reduce((best,current)=>correlation(current)>correlation(best)?current:best);
      profiles[profile] = {
        tipRange:range(upper), tipMin:Math.min(...upper), tipMax:Math.max(...upper),
        lowerTravel:lower.map(range), bottom:range(bottom), cutout, flat, lagSeconds:lag*.055
      };
    }
    renderer.destroy();
    return { travel, rootError, flatError, protectedError, stoppedError, sidewaysError, zeroWindError, split,
      featureTravel, reedTravel, groundError, woodlandRootError, woodlandRootSamples: rootPixels.length, woodlandProfiles, profiles };
  }, geometry);
  console.log(JSON.stringify(report));
  assert.ok(report.travel[0] > 8 && report.travel[0] > 2 * report.travel[1] && report.travel[1] > 1.5, 'grass tips and mid-stems bend by distinct distances');
  assert.equal(report.travel[2], 0, 'the root of a moving painted stem stays put');
  for (const key of ['rootError','flatError','protectedError','stoppedError','sidewaysError','zeroWindError','groundError','woodlandRootError']) assert.equal(report[key], 0, key);
  assert.ok(report.woodlandRootSamples > 40);
  assert.ok(report.split[0] < 10 && report.split[1] === 0 && report.split[2] > 220 && report.split[3] < 10, 'an erased gap splits two independent rooted spans');
  for (const shifts of [report.featureTravel, report.reedTravel]) {
    assert.ok(Math.max(...shifts) - Math.min(...shifts) >= 5, 'recognizable woodland tuft and reed details must move several pixels');
  }
  for (const [profile,measurement] of Object.entries(report.woodlandProfiles)) {
    assert.ok(measurement.max - measurement.min >= 2, profile + ' moves the matching painted woodland feature');
    assert.equal(measurement.stoneDelta,0,profile + ' leaves the riverbank stone unchanged');
  }
  const {tall, meadow, reeds} = report.profiles;
  for (const p of [tall, meadow, reeds]) {
    assert.equal(p.bottom, 0, 'lower contour pins the last painted row');
    assert.equal(p.cutout, 0, 'a masked hole stays still with every brush');
    assert.equal(p.flat, 0, 'motion alone never adds new material on a flat background');
  }
  assert.equal(Math.max(...tall.lowerTravel),0);
  assert.equal(Math.max(...reeds.lowerTravel),0);
  assert.ok(meadow.lowerTravel.filter(dx=>dx > 1).length >= 2,
    'a meadow gust passes through the interior of the lower field');
  assert.ok(reeds.lagSeconds >= .055 && reeds.lagSeconds < .45, 'reeds bend at the middle before the tips');
  assert.ok(reeds.tipMin < -1 && reeds.tipMax > 4, 'a reed rebounds past its upright position');
} finally { await browser.close(); }
