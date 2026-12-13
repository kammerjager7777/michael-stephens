// Michael Stephens: phase 1. Orbit-ring light (plain WebGL 1), staggered reveal,
// schools ruler, project-card clips, nav state. No libraries.
const doc = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phoneMQ = matchMedia('(max-width: 640px)');
const STAGGER = [0, 80, 135, 190, 245, 300];

/* Reveal (section 8): one observer; each batch staggers in DOM order.
   A rAF-throttled scroll check also reveals any group a fast scroll or jump skipped past. */
function setupReveal() {
  const hero = [...document.querySelectorAll('.hero .rv')];
  const groups = [...document.querySelectorAll('[data-reveal]')];
  if (reduced || !('IntersectionObserver' in window)) {
    for (const el of [...hero, ...groups]) el.classList.add('in');
    return;
  }
  for (const el of hero) el.classList.add('in');
  const pending = new Set(groups);
  const reveal = (els) => {
    els.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    els.forEach((el, i) => {
      if (!pending.delete(el)) return;
      io.unobserve(el);
      el.style.setProperty('--d', STAGGER[Math.min(i, STAGGER.length - 1)] + 'ms');
      el.style.willChange = 'opacity, transform';
      el.addEventListener('animationend', () => { el.style.willChange = ''; }, { once: true });
      el.classList.add('in');
    });
  };
  const io = new IntersectionObserver((entries) => {
    reveal(entries.filter((e) => e.isIntersecting).map((e) => e.target));
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
  for (const el of groups) io.observe(el);
  let queued = false;
  addEventListener('scroll', () => {
    if (queued || !pending.size) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const line = innerHeight * 0.88;
      reveal([...pending].filter((el) => el.getBoundingClientRect().top < line));
    });
  }, { passive: true });
}

/* Schools ruler (section 9): months since June 2014, floor 150 (Dec 2026). */
function setupRuler() {
  const ruler = document.querySelector('.ruler');
  if (!ruler) return;
  const now = new Date();
  const months = (now.getFullYear() - 2014) * 12 + (now.getMonth() - 5);
  ruler.style.setProperty('--n', String(Math.max(150, months)));
}

/* Nav pill state (section 11). */
function setupNav() {
  const links = [...document.querySelectorAll('.pill a')];
  if (!('IntersectionObserver' in window)) return;
  const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const seen = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) seen.set(e.target.id, e.isIntersecting);
    let current = null;
    for (const id of byId.keys()) if (seen.get(id)) current = id;
    for (const [id, a] of byId) {
      if (id === current) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  for (const id of byId.keys()) { const s = document.getElementById(id); if (s) io.observe(s); }
}

/* Project cards (section 10.2): a clip loads only on first hover or focus with a fine pointer. */
function setupCards() {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  let active = null;
  for (const card of document.querySelectorAll('.card')) {
    const media = card.querySelector('.media');
    const poster = media.querySelector('.poster');
    const video = media.querySelector('.clip');
    if (poster.hasAttribute('src')) media.classList.add('has-poster');
    const pending = poster.hasAttribute('data-asset-todo');
    if (pending || !fine || reduced || saveData || !media.dataset.clip) continue;
    let loaded = false;
    let resetTimer = 0;
    const start = () => {
      clearTimeout(resetTimer);
      if (active && active !== video) stopVideo(active);
      active = video;
      if (!loaded) {
        loaded = true;
        for (const [ext, type] of [['webm', 'video/webm'], ['mp4', 'video/mp4']]) {
          const s = document.createElement('source');
          s.src = media.dataset.clip + '.' + ext;
          s.type = type;
          video.append(s);
        }
        video.load();
      }
      const p = video.play();
      if (p && p.catch) p.catch(() => {});
    };
    const stopVideo = (v) => {
      v.pause();
      v.classList.remove('playing');
      resetTimer = setTimeout(() => { v.currentTime = 0; }, 240);
    };
    video.addEventListener('playing', () => video.classList.add('playing'));
    card.addEventListener('pointerenter', start);
    card.addEventListener('focusin', start);
    card.addEventListener('pointerleave', () => { stopVideo(video); if (active === video) active = null; });
    card.addEventListener('focusout', (e) => {
      if (card.contains(e.relatedTarget)) return;
      stopVideo(video);
      if (active === video) active = null;
    });
  }
}

/* Orbit-ring light (section 6.4, Appendix A). */
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;
uniform vec2 R;uniform float T;uniform float PH;uniform float G;
const vec3 BASE=vec3(0.0275,0.0431,0.0667);
const vec3 FLARE=vec3(1.0,0.416,0.169);
const vec3 FLAREW=vec3(1.0,0.70,0.48);
const vec3 ICE=vec3(0.851,0.910,0.969);
void main(){
  vec2 uv=gl_FragCoord.xy/R;
  vec2 ctr=PH>0.5?vec2(0.62,0.66):vec2(0.64,0.50);
  vec2 p=(gl_FragCoord.xy-R*ctr)/R.y;
  float t=T;
  float tilt=PH>0.5?-0.50:-0.34;float ca=cos(tilt),sa=sin(tilt);
  vec2 q=vec2(p.x*ca-p.y*sa,p.x*sa+p.y*ca);q.y*=2.05;
  float r=length(q);float ang=atan(q.y,q.x);
  vec3 col=BASE;
  col+=exp(-r*2.6)*0.05*mix(ICE*0.55,FLARE,smoothstep(-0.3,0.4,q.x));
  float hot=0.;
  for(int i=0;i<36;i++){
    float f=float(i)/35.0;
    float rad=0.12+pow(f,1.2)*0.50;
    float w=0.016*sin(ang*2.0+f*4.6+t*0.11)+0.007*cos(ang*3.0-f*3.1-t*0.07);
    float d=abs(r-(rad+w));
    float line=exp(-d*(PH>0.5?330.0:430.0))+exp(-d*80.0)*0.04;
    float ph=0.5+0.5*cos(ang-0.8+f*1.2-t*0.0873);
    float arc=0.16+0.84*pow(ph,6.0);
    float fade=smoothstep(0.0,0.12,f)*smoothstep(1.0,0.8,f);
    vec3 tint=mix(ICE*0.95,FLARE,smoothstep(0.35,0.80,ph));
    col+=line*arc*fade*tint*0.9;
    hot+=line*pow(ph,10.0)*fade;
  }
  col+=hot*FLAREW*0.35;
  col+=exp(-abs(r-0.215)*24.0)*pow(0.5+0.5*cos(ang-0.8-t*0.0873),4.0)*FLARE*0.16;
  float m=smoothstep(0.0,0.34,uv.x)*smoothstep(1.0,0.86,uv.x);
  m*=smoothstep(0.0,0.2,uv.y)*smoothstep(1.0,0.78,uv.y);
  col=mix(BASE,col,m);
  float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  col+=(g-0.5)*0.014*G;
  gl_FragColor=vec4(col,1.);
}`;

function setupOrbit() {
  const canvas = document.getElementById('orbit');
  if (!canvas) return;
  const hero = document.querySelector('.hero');
  let gl = null, prog = null, U = null;
  let raf = 0, t = 20, last = 0, visible = true, dead = false, shown = false;
  let dpr = 1, frames = [];

  const toStill = () => {
    dead = true;
    cancelAnimationFrame(raf);
    raf = 0;
    canvas.remove();
  };

  const build = () => {
    gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    if (!hp || hp.precision === 0) return false;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
    if (!v || !f) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    U = { R: gl.getUniformLocation(prog, 'R'), T: gl.getUniformLocation(prog, 'T'), PH: gl.getUniformLocation(prog, 'PH'), G: gl.getUniformLocation(prog, 'G') };
    gl.uniform1f(U.G, 1);
    return true;
  };

  const capDpr = () => Math.min(window.devicePixelRatio || 1, phoneMQ.matches ? 1.25 : 1.5);
  const size = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(U.R, w, h);
    gl.uniform1f(U.PH, phoneMQ.matches ? 1 : 0);
  };
  const draw = () => {
    gl.uniform1f(U.T, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!shown) { shown = true; canvas.classList.add('on'); }
  };

  const frame = (now) => {
    raf = 0;
    if (dead || !visible || document.hidden) return;
    if (last) {
      const dt = (now - last) / 1000;
      t += Math.min(dt, 0.1);
      frames.push(now - last);
      if (frames.length >= 90) {
        const sorted = frames.slice().sort((a, b) => a - b);
        frames = [];
        if (sorted[45] > 20) {
          if (dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); size(); }
          else { toStill(); return; }
        }
      }
    }
    last = now;
    draw();
    raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (dead || reduced || raf || !visible || document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  if (!build()) { toStill(); return; }
  dpr = capDpr();
  size();
  draw();
  if (reduced) return;

  let rt = 0;
  new ResizeObserver(() => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (dead) return; dpr = Math.min(dpr, capDpr()); size(); if (!raf) draw(); }, 120);
  }).observe(canvas);
  new IntersectionObserver((es) => {
    visible = es[es.length - 1].isIntersecting;
    if (visible) start(); else stop();
  }, { threshold: 0 }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); canvas.classList.remove('on'); });
  canvas.addEventListener('webglcontextrestored', () => {
    if (dead) return;
    if (!build()) { toStill(); return; }
    size();
    draw();
    start();
  }, { once: true });
  start();
}

setupReveal();
setupRuler();
setupNav();
setupCards();
try { setupOrbit(); } catch { const c = document.getElementById('orbit'); if (c) c.remove(); }
