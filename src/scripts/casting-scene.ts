import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { disturbSlosh } from './casting-fluid';
import { getCastingFrame } from './casting-camera';
import { smooth, storyState, characterizationStart, peopleStart, peopleEnd, rolloutStart } from './casting-story';
import { buildCaster } from './casting-model';
import { storyEnd, processingProgress } from './casting-story';
import { createProcessingLine } from './processing-machinery';
import { followLine } from './processing-camera';
import { feedStart } from './processing-state';

export function initCastingExperience() {
  const track = document.querySelector<HTMLElement>('.scroll-track')!;
  const viewport = document.querySelector<HTMLElement>('#casting-viewport')!;
  const canvas = document.querySelector<HTMLCanvasElement>('#casting-canvas')!;
  const stage = document.querySelector<HTMLElement>('.stage')!;
  const panels = Array.from(document.querySelectorAll<HTMLElement>('.story > *'));
  const chapters = Array.from(document.querySelectorAll<HTMLAnchorElement>('.chapter-nav a'));
  const profiles = Array.from(document.querySelectorAll<HTMLElement>('.profile-stack article'));
  const [previous, next] = document.querySelectorAll<HTMLAnchorElement>('.profile-controls a');
  const counter = document.querySelector('.profile-controls b')!;
  const hint = document.querySelector<HTMLAnchorElement>('.scroll-hint')!;
  const toggle = document.querySelector<HTMLButtonElement>('.motion-toggle')!;
  const knifeLabel = document.querySelector<HTMLElement>('.knife-label')!;
  const meter = document.querySelector<HTMLElement>('.scroll-meter')!;
  let water = 0, activeProfile = -1;
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = media.matches, progress = 0, activeChapter = -1, disposed = false;
  let renderer: THREE.WebGLRenderer | undefined;
  const cleanup: (() => void)[] = [];
  const on = (target: EventTarget, type: string, handler: EventListener) => {
    target.addEventListener(type, handler); cleanup.push(() => target.removeEventListener(type, handler));
  };
  const updateButton = () => {
    toggle.setAttribute('aria-pressed', String(paused));
    const label = paused ? 'Play motion' : 'Pause motion';
    toggle.querySelector('span')!.textContent = label;
    toggle.setAttribute('aria-label', label);
  };
  updateButton();
  on(toggle, 'click', () => { paused = !paused; updateButton(); });
  const display = (el: HTMLElement, alpha: number, y: string) => {
    el.style.visibility = alpha > 0 ? 'visible' : 'hidden';
    el.style.opacity = String(alpha);
    el.style.transform = `translateY(${y})`;
  };
  const showChapter = (p: number) => {
    const { index, water: level } = storyState(p, profiles.length);
    const chapter = chapters.reduce((active, link, i) => p >= Number(link.dataset.start) ? i : active, 0);
    const reduced = media.matches;
    const chapterId = chapters[chapter].hash.slice(1);
    water = reduced ? Number(['water', 'characterization', 'team'].includes(chapterId)) : level;
    stage.style.setProperty('--water', String(water));
    stage.style.setProperty('--shadowgraph', String(smooth(.68, 1, water)));
    meter.style.transform = `scaleX(${p/storyEnd})`;
    if (chapter !== activeChapter) {
      activeChapter = chapter;
      stage.dataset.chapter = chapterId;
      chapters.forEach((link, i) => {
        if (i === chapter) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
        panels[i].setAttribute('aria-hidden', String(i !== chapter));
        panels[i].inert = i !== chapter;
      });
      const last = chapter === chapters.length - 1;
      hint.querySelector('span')!.textContent = last ? 'Back to start' : 'Scroll to explore';
      hint.setAttribute('aria-label', last ? 'Back to start' : 'Continue to next chapter');
      hint.querySelector('svg')!.style.transform = last ? 'rotate(180deg)' : '';
      hint.href = chapters[(chapter + 1) % chapters.length].hash;
    }
    if (index !== activeProfile) {
      activeProfile = index;
      counter.textContent = String(index + 1).padStart(2,'0');
      previous.href = index ? `#person-${index-1}` : '#characterization';
      next.href = index < profiles.length - 1 ? `#person-${index+1}` : '#cooling';
      previous.setAttribute('aria-label', index ? 'Previous profile' : 'Return to bubble characterization');
      next.setAttribute('aria-label', index < profiles.length - 1 ? 'Next profile' : 'Continue to cooling');
      profiles.forEach((el, i) => el.setAttribute('aria-hidden', String(index !== i)));
    }
    const weights = [
      1 - smooth(.009,.095,p),
      smooth(.116,.172,p)*(1-smooth(.24,.282,p)),
      smooth(.284,.323,p)*(1-smooth(.359,characterizationStart,p)),
      smooth(characterizationStart,.403,p)*(1-smooth(.441,peopleStart,p)),
      smooth(peopleStart,peopleStart+.016,p)*(1-smooth(peopleEnd-.016,peopleEnd,p)),
      smooth(.737,.798,p)*(1-smooth(.90,rolloutStart,p)),
      smooth(rolloutStart,.958,p)*(1-smooth(.997,1.012,p)),
      smooth(1.012,1.032,p)*(1-smooth(1.112,1.126,p)),
      smooth(1.126,1.147,p)*(1-smooth(1.219,1.232,p)),
      smooth(1.232,1.25,p)*(1-smooth(1.358,1.37,p)),
      smooth(1.386,1.422,p),
    ];
    panels.forEach((el, i) => {
      const alpha = reduced ? Number(chapter === i) : weights[i];
      const y = i === 0 ? -(1-alpha)*40 : -50 + (1-alpha)*8;
      display(el, alpha, y+'%');
    });
    if (chapterId === 'team') hint.href = next.hash;
  };
  gsap.registerPlugin(ScrollTrigger);
  const state = { progress: 0 };
  const makeTimeline = () => gsap.to(state, {
    progress: storyEnd, ease: 'none',
    scrollTrigger: {
      trigger: track, start: 'top top', end: () => '+=' + (track.offsetHeight - stage.offsetHeight),
      scrub: media.matches ? true : .42,
    },
    onUpdate: () => { progress = state.progress; showChapter(progress); },
  });
  let timeline = makeTimeline();
  showChapter(progress);
  on(media, 'change', () => {
    paused = media.matches; updateButton();
    timeline.scrollTrigger?.kill(); timeline.kill();
    state.progress = 0;
    timeline = makeTimeline();
    ScrollTrigger.refresh(); showChapter(progress);
  });
  cleanup.push(() => { timeline.scrollTrigger?.kill(); timeline.kill(); });

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.localClippingEnabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .89;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-7, 7, 7, -7, .1, 102);
    // The camera orientation stays fixed; the assembly itself rotates into isometric.
    camera.position.set(0, 0, 40); camera.lookAt(0, 0, 0);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment(); const environment = pmrem.fromScene(room, .04);
    scene.environment = environment.texture; scene.environmentIntensity = .42; room.dispose(); pmrem.dispose();
    const ambient = new THREE.HemisphereLight('#e2f2ff', '#221712', 1.05);
    scene.add(ambient);
    // Anchor the shadow projection to the machine. The same metal edges stay
    // on the same shadow texels as the camera follows the mold and turns.
    const key = new THREE.DirectionalLight('#ffeedc', 3.7);
    key.target.position.set(0, 4.75, 4.5);
    key.position.set(-12, 18.75, 11.5);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.001;
    Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: .5, far: 60 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = .012;
    const rim = new THREE.DirectionalLight('#acdcff', 4); rim.position.set(6, 8, -4); scene.add(rim);
    const strip = new THREE.DirectionalLight('#deefff', 1.15);
    strip.position.set(10,1,2); scene.add(strip);
    const caster = buildCaster(); scene.add(caster.root);
    caster.root.add(key, key.target);
    const line=createProcessingLine(caster.root,caster.steelMap);
    const nozzleEnd=new THREE.Vector3();
    const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
    const lastHit = new THREE.Vector3();
    let overSteel = false;
    const clearPointer = () => { overSteel = false; canvas.classList.remove('is-stirring'); };
    on(canvas, 'pointermove', ((event: PointerEvent) => {
      if (event.pointerType === 'touch' || paused || media.matches || !inView || document.hidden) { clearPointer(); return; }
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
      caster.root.updateMatrixWorld(true); camera.updateMatrixWorld(true);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(caster.pool, false)[0];
      // The opaque front wall in the final assembly occludes the liquid.
      const frontHit = raycaster.intersectObject(caster.tundishFront, false)[0];
      const blocked = frontHit && hit && frontHit.distance < hit.distance && (caster.tundishFront.material as THREE.MeshStandardMaterial).opacity > .65;
      if (!hit || blocked) { clearPointer(); return; }
      const point = caster.root.worldToLocal(hit.point);
      if (overSteel) disturbSlosh(caster.tundishSurface.slosh, point.x - lastHit.x, point.z - lastHit.z);
      lastHit.copy(point); overSteel = true; canvas.classList.add('is-stirring');
    }) as EventListener);
    on(canvas, 'pointerleave', clearPointer);
    on(canvas, 'pointercancel', clearPointer);
    on(window, 'blur', clearPointer);
    on(window, 'scroll', clearPointer);
    on(toggle, 'click', clearPointer);
    on(media, 'change', clearPointer);
    cleanup.push(clearPointer);
    // Model-space pivot is followed by translation, never by camera orbit.
    const pivot = new THREE.Vector3(), rotatedPivot = new THREE.Vector3();
    let width = 1, height = 1, captionAbove = false, inView = true, lastTime = 0, seconds = 0;
    let lastProgress = -1, lastPullout = -1;
    on(media, 'change', () => { lastProgress = -1; });
    const resize = () => {
      lastProgress = -1;
      clearPointer();
      width = viewport.clientWidth; height = viewport.clientHeight;
      captionAbove = getComputedStyle(viewport).getPropertyValue('--caption-position').trim() === 'above';
      renderer!.setSize(width, height, false);
    };
    const observer = new ResizeObserver(resize); observer.observe(viewport); resize();
    const intersection = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }, { rootMargin: '100px' });
    intersection.observe(track);
    const render = (now: number) => {
      if (disposed) return;
      const dt = Math.min((now - lastTime) / 1000, .05); lastTime = now;
      if (!inView || document.hidden || (paused && progress === lastProgress)) return;
      if (!paused) seconds += dt;
      const p = progress;
      const aspect = width / Math.max(1,height);
      const lineP=processingProgress(p,media.matches);
      const base=getCastingFrame(p,aspect,media.matches,captionAbove);
      const { reveal, pullout, halfHeight, pivotY, pivotZ, pitch, yaw }=followLine(lineP,aspect,captionAbove,base);
      // Front view → mold close-up → full isometric caster, with reversible extraction.
      caster.root.rotation.set(pitch, yaw, 0, 'XYZ');
      pivot.set(0, pivotY, pivotZ);
      rotatedPivot.copy(pivot).applyEuler(caster.root.rotation);
      caster.root.position.copy(rotatedPivot).negate();
      // Continuous portrait/landscape framing avoids a step during the pullback.
      camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
      camera.top = halfHeight; camera.bottom = -halfHeight; camera.updateProjectionMatrix();
      if (lastProgress !== p) {
        if (pullout !== lastPullout || lineP>=1 || lastProgress>1) {
          key.target.position.z=Math.max(4.5,pivotZ);
          key.position.z=key.target.position.z+7;
          renderer!.shadowMap.needsUpdate = true;
          lastPullout = pullout;
        }
        // Keep the backlit section emissive as the workshop lights go down.
        const roomLight = 1 - .89*smooth(.18, 1, water);
        ambient.intensity = 1.05*roomLight;
        scene.environmentIntensity = .42*roomLight;
        key.intensity = 3.7*roomLight;
        rim.intensity = 4*roomLight;
        strip.intensity = 1.15*roomLight;
        caster.root.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        caster.advanceSlab(pullout,smooth(1,feedStart,lineP));
        line.update(lineP);
        const showKnife=smooth(1.47,1.5,lineP);
        knifeLabel.style.visibility=showKnife?'visible':'hidden';
        if(showKnife>0){
          nozzleEnd.copy(line.target).applyMatrix4(caster.root.matrixWorld).project(camera);
          const x=(nozzleEnd.x+1)*width/2;
          knifeLabel.style.left=x+'px';
          knifeLabel.style.top=(1-nozzleEnd.y)*height/2+'px';
          knifeLabel.style.opacity=String(showKnife);
          knifeLabel.style.setProperty('--leader',Math.max(16,Math.min(width*.22,width-x-knifeLabel.offsetWidth-18))+'px');
        }
        lastProgress = p;
      }

      caster.tundishFront.visible = reveal > 0;
      (caster.tundishFront.material as THREE.MeshStandardMaterial).opacity = reveal;
      line.tick(lineP,seconds);
      if(lineP<1.12) caster.updateLiquids(seconds, paused ? 0 : dt, water, media.matches, reveal);
      if (!paused && lineP<1.2) for (const { mesh, direction } of caster.rollers) mesh.rotateY(direction*dt*.5);
      caster.steam.visible = reveal > 0;
      caster.steam.children.forEach((object, i) => {
        const rise = (seconds * .13 + i * .137) % 1;
        object.position.set(Math.sin(i * 7.1) * 1.6, 1.4 + rise * 2.1, 1.5 + (i % 6) * .9);
        object.scale.setScalar(.6 + rise * 1.6);
        (object as THREE.Sprite).material.opacity = Math.sin(rise * Math.PI) * .34 * reveal;
      });
      renderer!.render(scene, camera);
      if (!viewport.dataset.rendered) viewport.dataset.rendered = 'true';
    };
    renderer.setAnimationLoop(render);
    viewport.classList.add('scene-ready');
    on(canvas, 'webglcontextlost', ((event: Event) => {
      event.preventDefault(); renderer?.setAnimationLoop(null); viewport.classList.remove('scene-ready'); toggle.hidden = true;
      const message = document.querySelector('.fallback-message');
      if (message) message.textContent = 'The 3D view was interrupted. Reload to restore it, or continue through the process below.';
    }) as EventListener);
    cleanup.push(() => {
      observer.disconnect(); intersection.disconnect(); renderer?.setAnimationLoop(null);
      caster.flow.dispose(); environment.dispose();
      const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
      scene.traverse(object => {
        if (object instanceof THREE.Sprite) materials.add(object.material);
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh) {
          geometries.add(object.geometry);
          (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => materials.add(m));
        }
      });
      geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
      caster.textures.forEach(t => t.dispose()); renderer?.dispose();
    });
  } catch (error) {
    renderer?.dispose();
    const message = document.querySelector('.fallback-message');
    if (message) message.textContent = 'The 3D view needs WebGL. You can still explore each process chapter and meet the team.';
    toggle.hidden = true;
    console.warn('Casting view unavailable:', error);
  }
  const dispose = () => { if (disposed) return; disposed = true; cleanup.forEach(fn => fn()); };
  on(window, 'pagehide', ((event: PageTransitionEvent) => { if (!event.persisted) dispose(); }) as EventListener);
  if (import.meta.hot) import.meta.hot.dispose(dispose);
}
