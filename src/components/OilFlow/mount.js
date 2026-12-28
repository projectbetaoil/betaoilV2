import { createLiquid } from './liquid.js';
import { createBloodFlat } from './bloodFlat.js';
import { reviewFrame } from './oilReview.js';

export function mountOilFlow(root) {
  const select = selector => root.querySelector(selector);
  const figure = select('figure');
  const vessel = select('[data-flat]');
  const stage = select('section');
  const hint = select('[data-hint]');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canUseGL = root.dataset.mode !== 'canvas' && !still &&
    !navigator.connection?.saveData && (navigator.deviceMemory ?? 8) >= 4 &&
    (navigator.hardwareConcurrency ?? 8) >= 6 && !!window.WebGL2RenderingContext;
  const paintOil = createLiquid(select('[data-liquid]'), still, canUseGL);
  const options = {mobile: root.clientWidth < 760, strong: true, still, wallReview: true, paintOil};
  const flat = createBloodFlat(vessel, options);
  const events = new AbortController();
  const {signal} = events;
  let scene = flat, gl, upgrading = false, visible = false;
  let pos = -1, velocity = 0, raf = 0, lastTime = 0;
  const active = () => visible && !document.hidden && !signal.aborted;
  const story = () => ({
    share: 1, ring: false, clearH: .2,
    clear: reviewFrame(pos, vessel.clientWidth / Math.max(1,vessel.clientHeight)).clear
  });

  function update(now) {
    raf = 0;
    if (!active()) return;
    const rect = root.getBoundingClientRect();
    const range = Math.max(1, rect.height - stage.clientHeight);
    const goal = Math.min(1,Math.max(0,-rect.top / range));
    const dt = Math.max(0,Math.min(.064,(now-lastTime)/1000));
    lastTime = now;
    const omega = 9.5, decay = Math.exp(-omega*dt);
    const delta = pos-goal, impulse = velocity+omega*delta;
    if (still || pos < 0 || (Math.abs(delta)<.0002 && Math.abs(velocity)<.002)) {
      pos = goal;
      velocity = 0;
    } else {
      pos = goal+(delta+impulse*dt)*decay;
      velocity = (velocity-omega*impulse*dt)*decay;
    }
    if (hint) {
      const message = pos>.985 ? '↑ เลื่อนขึ้นเพื่อย้อนดู' : '↓ เลื่อนลงเพื่อดูน้ำมันมะกอกไหลผ่าน';
      if (hint.textContent !== message) hint.textContent = message;
    }
    scene.story(story());
    if (pos !== goal || velocity) raf = requestAnimationFrame(update);
  }

  function kick() {
    if (!raf && active()) {
      lastTime = performance.now();
      raf = requestAnimationFrame(update);
    }
  }

  function restore() {
    if (scene !== gl || signal.aborted) return;
    gl.stop();
    scene = flat;
    figure.classList.remove('ready');
    scene.story(story());
    if (active()) scene.start();
  }

  async function upgrade() {
    upgrading = true;
    try {
      const {createBloodScene} = await import('./bloodScene.js');
      if (signal.aborted) return;
      const canvas = select('[data-gl]');
      gl = createBloodScene(canvas,options);
      await gl.ready;
      if (signal.aborted || canvas.getContext('webgl2')?.isContextLost()) return;
      gl.story(story());
      gl.setMode('ldl');
      gl.adopt(flat.state());
      canvas.addEventListener('webglcontextlost',restore,{signal});
      flat.stop();
      scene = gl;
      if (active()) scene.start();
      figure.classList.add('ready');
    } catch (error) {
      restore();
      console.warn('OilFlow is using Canvas',error);
    }
  }

  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!active()) {
      scene.stop();
      return;
    }
    pos = -1;
    update(performance.now());
    scene.start();
    if (canUseGL && !upgrading) upgrade();
  }
  flat.story(story()); // betaoil-journey: เข้าโหมดเรื่องเล่าก่อน ไม่ให้ LDL ไปเกาะผนัง (ไม่มีคราบที่ผนัง)
  flat.setMode('ldl');
  const observer = new IntersectionObserver(entries => {
    visible = entries[entries.length-1].isIntersecting;
    sync();
  });
  observer.observe(root);
  const resize = new ResizeObserver(kick);
  resize.observe(root);
  resize.observe(stage);
  document.addEventListener('scroll',kick,{signal,capture:true,passive:true});
  window.addEventListener('resize',kick,{signal});
  document.addEventListener('visibilitychange',sync,{signal});

  return () => {
    events.abort();
    observer.disconnect();
    resize.disconnect();
    cancelAnimationFrame(raf);
    gl?.dispose();
    flat.dispose();
    figure.classList.remove('ready');
  };
}
