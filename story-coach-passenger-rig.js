(function (w) {
  'use strict';

  // Coordinates are measured on the approved 2:3 portrait, fitted inside a square token.
  const svgNS = 'http://www.w3.org/2000/svg';
  const tokenX = u => (1 + 4 * u) / 6;
  const point = (u, v) => ({x:tokenX(u), y:v});
  const rest = {
    head:point(.505,.163), neck:point(.504,.263),
    hip:point(.504,.607), leftKnee:point(.348,.614), rightKnee:point(.679,.609),
    leftFoot:point(.345,.839), rightFoot:point(.640,.790)
  };
  const links = [
    ['head','neck'], ['neck','hip'], ['hip','leftKnee'], ['hip','rightKnee'],
    ['leftKnee','leftFoot'], ['rightKnee','rightFoot']
  ];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function ease(a,b,n) {
    const u = clamp((n-a)/(b-a),0,1);
    return u*u*(3-2*u);
  }
  function lowerLegWeight(x,y,knee,foot) {
    // The hanging coat overlaps the breeches on either side of the knees.
    const alongShin=ease(knee.y,foot.y,y);
    const axis=knee.x+(foot.x-knee.x)*alongShin;
    const width=.055+.052*ease(.74,.82,y);
    return ease(knee.y+.018,knee.y+.096,y)*(1-ease(width,width+.018,Math.abs(x-axis)));
  }
  // The face is a single cutout. Only the two lower legs use displacement maps.
  const bones = [
    {key:'head',pivot:'neck',frequency:9.5,damping:.96,limit:1.9,
      drive:(vertical,angular) => -.115*vertical-.46*angular},
    {key:'leftFoot',pivot:'leftKnee',frequency:7.2,damping:.43,limit:6.2,
      drive:(vertical,angular) => .24*vertical+1.05*angular,
      weight:(x,y) => lowerLegWeight(x,y,rest.leftKnee,rest.leftFoot)},
    {key:'rightFoot',pivot:'rightKnee',frequency:9.4,damping:.61,limit:4.8,
      drive:(vertical,angular) => .175*vertical+1.32*angular,
      weight:(x,y) => lowerLegWeight(x,y,rest.rightKnee,rest.rightFoot)}
  ];
  const radians = Math.PI/180;
  const fieldRange = 1.24;
  const gutter = .08;
  const extent = 1+2*gutter;
  const region = {x:-gutter,y:-gutter,width:extent,height:extent};
  const fields = new Map();
  let serial = 0;
  const passengerId = 'linin-coach-boblin-passenger';
  const passengerSelector = '[data-token-id="'+passengerId+'"]';
  const expressions = ['listening','speaking','teasing'];
  const textures = new Map();
  const requested = new WeakMap();

  // Traced below the ears and jaw in the original 768×1152 art. A narrow overlap
  // stays inside the neck and hides the join against the stationary collar.
  const neckSeam = [[-192,280],[208,280],[239,283],[268,287],[300,295],
    [327,297],[347,304],[365,312],[393,314],[421,308],[439,299],
    [449,285],[454,273],[463,262],[481,252],[535,251],[960,251]];
  function neckClip(top) {
    const border=neckSeam.map(([x,y]) =>
      ((x+192)/1152*100).toFixed(3)+'% '+((y+(top?4:-5))/1152*100).toFixed(3)+'%').join(',');
    return 'polygon('+border+(top?',100% 0,0 0)':',100% 100%,0 100%)');
  }

  function texturePath(expression) {
    return 'assets/stories/objects/lin-in/boblin-coach-'+expression+'.webp';
  }
  function expressionFor(page) {
    if (page?.speaker !== 'lin-in-goblin-friend' || page.emotion==='quiet') return 'listening';
    return page.emotion==='teasing' ? 'teasing' : 'speaking';
  }
  function initialTexture(id,page,token) {
    if (id!==passengerId) return null;
    const expression=expressionFor(page), path=texturePath(expression);
    // Old episode snapshots point at a sideways gaze. Set both sources before inserting the token.
    token.style.setProperty('--seat-texture','url("'+path+'")');
    token.dataset.passengerExpression=expression;
    return path;
  }
  function loadTexture(expression) {
    if (textures.has(expression)) return textures.get(expression);
    const img = new Image();
    img.src = texturePath(expression);
    const texture = {img,ready:false};
    textures.set(expression,texture);
    texture.loaded = img.decode().then(() => {texture.ready=true;}, () => {textures.delete(expression);});
    return texture;
  }

  function present(world,page) {
    const token = world?.querySelector(passengerSelector+':not([hidden])');
    const art = token?.querySelector('img');
    if (!art) return;
    const expression = expressionFor(page);
    requested.set(art,expression);
    const texture = loadTexture(expression);
    function apply() {
      // The player can skip a line or redraw the token while its image is decoding.
      const owner = art.closest(passengerSelector);
      if (!texture.ready || requested.get(art)!==expression || !owner || owner.dataset.passengerExpression===expression) return;
      art.src=texture.img.src;
      owner.style.setProperty('--seat-texture','url("'+texture.img.src+'")');
      owner.dataset.passengerExpression=expression;
    }
    if (texture.ready) apply();
    else texture.loaded.then(apply);
    for (const other of expressions) if (other!==expression) loadTexture(other);
  }

  function svg(tag,attributes) {
    const el = document.createElementNS(svgNS,tag);
    for (const [key,value] of Object.entries(attributes||{})) el.setAttribute(key,value);
    return el;
  }

  // R and G encode inverse displacement. The small fields are shared by every ride.
  // No source-sprite pixels are read, so the same renderer works from file: previews.
  function fieldImage(bone) {
    if (fields.has(bone.key)) return fields.get(bone.key);
    const side = 96;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const field = ctx.createImageData(side,side);
    const pivot = rest[bone.pivot];
    for (let row=0;row<side;row++) {
      const y = (row+.5)/side*extent-gutter;
      for (let col=0;col<side;col++) {
        const x = (col+.5)/side*extent-gutter;
        const weight = bone.weight(x,y);
        const i = 4*(row*side+col);
        field.data[i] = 255*(.5+(y-pivot.y)*weight/fieldRange);
        field.data[i+1] = 255*(.5-(x-pivot.x)*weight/fieldRange);
        field.data[i+3] = 255;
      }
    }
    ctx.putImageData(field,0,0);
    const url = canvas.toDataURL('image/png');
    fields.set(bone.key,url);
    return url;
  }

  function mount(token) {
    const art = token?.querySelector('img');
    if (!art || !w.SVGFEDisplacementMapElement || !w.CSS?.supports('filter','url("#rig")')) return null;
    const legs = bones.filter(bone => bone.key!=='head');
    const maps = legs.map(fieldImage);
    if (maps.some(url=>!url)) return null;

    const id = 'zg-coach-rig-'+(++serial);
    const defsSvg = svg('svg',{width:0,height:0,'aria-hidden':'true'});
    defsSvg.style.cssText='position:absolute;pointer-events:none';
    const defs = svg('defs');
    const filter = svg('filter',{...region,id,filterUnits:'objectBoundingBox',primitiveUnits:'objectBoundingBox',
      'color-interpolation-filters':'sRGB'});
    defs.appendChild(filter);
    defsSvg.appendChild(defs);
    const deformations = new Map();
    legs.forEach((bone,i) => {
      const map = svg('feImage',{...region,href:maps[i],result:'field'+i,preserveAspectRatio:'none'});
      const deform = svg('feDisplacementMap',{in:i?'pose'+(i-1):'SourceGraphic',in2:'field'+i,result:'pose'+i,
        ...region,scale:0,xChannelSelector:'R',yChannelSelector:'G'});
      filter.append(map,deform);
      deformations.set(bone.key,deform);
    });
    const joints = bones.map(bone => ({bone,deform:deformations.get(bone.key),angle:0,speed:0,manual:null,lastScale:'0'}));
    const assembly = document.createElement('span');
    assembly.className = 'zg-passenger-assembly';
    const skin = document.createElement('span');
    skin.className = 'zg-passenger-skin';
    skin.style.clipPath = neckClip(false);
    const head = document.createElement('span');
    head.className = 'zg-passenger-head';
    head.style.clipPath = neckClip(true);
    head.style.transformOrigin = rest.neck.x*100+'% '+rest.neck.y*100+'%';
    art.before(assembly);
    assembly.append(skin,head);
    skin.appendChild(art);
    token.appendChild(defsSvg);
    // A <base href> in the standalone player must not redirect a same-document filter URL.
    const address = new URL(document.URL);
    address.hash = id;
    const filterURL = 'url("'+address.href+'")';

    let enabled = true, showGuides = false, overlay = null, activeDrag = null;
    const nodes = new Map(), edges = [];
    function setScale(joint) {
      if (joint.bone.key==='head') {
        const angle=joint.angle.toFixed(3);
        if (joint.lastScale!==angle) {
          head.style.transform='rotate('+angle+'deg)';
          joint.lastScale=angle;
        }
        return;
      }
      const value = (joint.angle*radians*fieldRange).toFixed(5);
      if (joint.lastScale!==value) {
        joint.deform.setAttribute('scale',value);
        joint.lastScale=value;
      }
    }
    function warped(p) {
      let x=p.x, y=p.y;
      for (const j of joints) {
        if (j.bone.key==='head' && p!==rest.head) continue;
        const pivot = rest[j.bone.pivot], weight=j.bone.key==='head'?1:j.bone.weight(x,y);
        const angle = enabled ? j.angle*radians*weight : 0;
        if (!angle) continue;
        const dx=x-pivot.x, dy=y-pivot.y;
        const cos=Math.cos(angle),sin=Math.sin(angle);
        x=pivot.x+dx*cos-dy*sin; y=pivot.y+dx*sin+dy*cos;
      }
      return {x:1000*x,y:1000*y};
    }
    function drawGuides() {
      if (!overlay || !showGuides) return;
      const positions={};
      for (const [key,el] of nodes) {
        const p=warped(rest[key]); positions[key]=p;
        el.setAttribute('cx',p.x.toFixed(2));
        el.setAttribute('cy',p.y.toFixed(2));
      }
      for (let i=0;i<edges.length;i++) {
        const [a,b]=links[i],from=positions[a],to=positions[b];
        edges[i].setAttribute('x1',from.x);edges[i].setAttribute('y1',from.y);
        edges[i].setAttribute('x2',to.x);edges[i].setAttribute('y2',to.y);
      }
    }
    function step(dt,vertical,angular) {
      if (!enabled || dt<=0) return;
      dt=Math.min(dt,.04);
      // The longer hanging leg returns more slowly. Both settle as the road smooths out.
      for (const j of joints) {
        const b=j.bone;
        const target=j.manual===null?clamp(b.drive(vertical,angular),-b.limit,b.limit):j.manual;
        // Substep after a longer frame to keep stiff upper-body springs stable.
        const count=Math.ceil(dt/.012), h=dt/count;
        for(let s=0;s<count;s++){
          j.speed+=((target-j.angle)*b.frequency*b.frequency-2*b.damping*b.frequency*j.speed)*h;
          j.angle+=j.speed*h;
        }
        setScale(j);
      }
      drawGuides();
    }
    function reset() {
      endDrag();
      for(const j of joints){j.angle=0;j.speed=0;j.manual=null;setScale(j);}
      drawGuides();
    }
    function setEnabled(value) {
      enabled=!!value;
      skin.style.filter=enabled?filterURL:'none';
      token.classList.toggle('has-passenger-rig',enabled);
      if (!enabled) reset();
      drawGuides();
    }
    function guidePoint(event) {
      const matrix=overlay.getScreenCTM();
      return matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):null;
    }
    function moveDrag(event) {
      if(!activeDrag || activeDrag.pointer!==event.pointerId)return;
      const p=guidePoint(event);
      if(!p)return;
      const {joint,pivot,offset}=activeDrag;
      const a=Math.atan2(p.y/1000-pivot.y,p.x/1000-pivot.x);
      const d=Math.atan2(Math.sin(a-offset),Math.cos(a-offset))/radians;
      const limit=joint.bone.key==='head'?joint.bone.limit:9;
      joint.manual=clamp(d,-limit,limit);
      joint.angle=joint.manual;joint.speed=0;setScale(joint);drawGuides();
      event.stopPropagation();
    }
    function endDrag(event) {
      if(!activeDrag || (event && activeDrag.pointer!==event.pointerId))return;
      const {joint,pointer}=activeDrag;
      activeDrag=null;
      joint.manual=null;
      if(overlay?.hasPointerCapture(pointer))overlay.releasePointerCapture(pointer);
      if(w.matchMedia('(prefers-reduced-motion: reduce)').matches){
        joint.angle=0;joint.speed=0;setScale(joint);drawGuides();
      }
      event?.stopPropagation();
    }
    function makeGuides() {
      overlay=svg('svg',{viewBox:'0 0 1000 1000','aria-hidden':'true'});
      overlay.classList.add('zg-passenger-joints');
      overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;overflow:visible;touch-action:none';
      for(const pair of links){
        const line=svg('line',{stroke:'#f6d58f','stroke-width':3.4,'stroke-opacity':.91,'stroke-linecap':'round'});
        edges.push(line);overlay.appendChild(line);
      }
      for(const key of Object.keys(rest)){
        const movable=joints.some(j=>j.bone.key===key);
        const el=svg('circle',{'data-joint':key,r:key==='hip'?11:movable?12:6,
          fill:key==='hip'?'#ecc778':movable?'#4cbdc3':'#ceb383',stroke:'#28231e','stroke-width':3});
        if(movable)el.style.cssText='pointer-events:all;cursor:grab;touch-action:none';
        nodes.set(key,el);overlay.appendChild(el);
      }
      overlay.addEventListener('pointerdown',event=>{
        const joint=joints.find(j=>j.bone.key===event.target.dataset.joint);
        if(!enabled || !joint || activeDrag || event.button!==0)return;
        const p=guidePoint(event); if(!p)return;
        const pivot=rest[joint.bone.pivot];
        activeDrag={joint,pivot,pointer:event.pointerId,
          offset:Math.atan2(p.y/1000-pivot.y,p.x/1000-pivot.x)-joint.angle*radians};
        joint.manual=joint.angle;
        overlay.setPointerCapture(event.pointerId);
        event.stopPropagation();event.preventDefault();
      });
      overlay.addEventListener('pointermove',moveDrag);
      overlay.addEventListener('pointerup',endDrag);
      overlay.addEventListener('pointercancel',endDrag);
      overlay.addEventListener('lostpointercapture',endDrag);
      overlay.addEventListener('click',event=>event.stopPropagation());
      token.appendChild(overlay);
    }
    function setGuides(value) {
      showGuides=!!value;
      if(showGuides && !overlay)makeGuides();
      if(overlay)overlay.style.display=showGuides?'block':'none';
      if(!showGuides)endDrag();
      drawGuides();
    }
    function rebind(nextToken) {
      // A world redraw recreates the button. Keep the decoded image, filter and live springs.
      const nextArt=nextToken.querySelector('img');
      if (!nextArt) return false;
      nextArt.replaceWith(assembly);
      nextToken.appendChild(defsSvg);
      if (overlay) nextToken.appendChild(overlay);
      for (const key of ['--seat-texture','--seat-blur','--seat-lean']) {
        const value=token.style.getPropertyValue(key);
        if (value) nextToken.style.setProperty(key,value);
      }
      if (token.dataset.passengerExpression) nextToken.dataset.passengerExpression=token.dataset.passengerExpression;
      nextToken.classList.toggle('has-passenger-rig',enabled);
      token=nextToken;
      return true;
    }
    function dispose() {
      endDrag();
      overlay?.remove();defsSvg.remove();
      assembly.replaceWith(art);
      token.classList.remove('has-passenger-rig');
    }
    setEnabled(true);
    return {step,reset,dispose,setGuides,setEnabled,rebind};
  }
  w.ZargotaCoachPassengerRig={mount,present,initialTexture};
})(window);
