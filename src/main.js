import './style.css';
import { profile, achievements, experience, skills, projects } from './data.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, attrs = {}, children = []) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c) n.append(c);
  return n;
};

// ---------- content ----------
$('#achievements').append(...achievements.map((a) => el('li', {}, [el('strong', { text: a.title }), a.text])));
$('#timeline').append(...experience.map((x) => el('li', {}, [
  el('span', { class: 'period', text: x.period }),
  el('h3', { text: x.company }),
  el('div', { class: 'role', text: x.role }),
  el('p', { text: x.text }),
])));
$('#skills-list').append(...Object.entries(skills).map(([group, items]) => el('div', { class: 'skill-group' }, [
  el('h3', { text: group }),
  el('ul', { class: 'chips' }, items.map((s) => el('li', { text: s }))),
])));
$('#socials').append(...profile.links.map((l) => el('li', {}, el('a', { href: l.url, target: '_blank', rel: 'noopener', text: l.label }))));
$('#mail-link').href = `mailto:${profile.email}`;
$('#year').textContent = new Date().getFullYear();
$('.hud-total').textContent = String(projects.length).padStart(2, '0');

$('#projects').append(...projects.map((p, i) => el('section', { class: 'section project', id: p.id, 'data-cam': `p${i}`, 'data-index': i }, [
  el('article', { class: 'panel project-card', tabindex: '0', role: 'button', 'aria-label': `${p.name}: open details`, onclick: () => openModal(i), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openModal(i); } } }, [
    el('img', { class: 'thumb', src: `/img/${p.images[0]}`, alt: `${p.name} screenshot`, loading: 'lazy', width: 800, height: 450 }),
    el('div', { class: 'card-cols' }, [
      el('div', { class: 'card-main' }, [
        el('span', { class: 'num', text: `${String(i + 1).padStart(2, '0')} · ${p.date}` }),
        el('h2', { text: p.name }),
        el('div', { class: 'meta' }, [
          el('span', { class: 'tag hl', text: p.role }),
          el('span', { class: 'tag', text: p.client }),
          el('span', { class: 'tag', text: p.platforms }),
        ]),
        el('p', { class: 'desc', text: p.description }),
        el('button', { class: 'link-btn', type: 'button', text: 'Details and screenshots →' }),
      ]),
      // Shown only in the 2D layout; in 3D the card stays compact next to the floating screen.
      el('div', { class: 'card-resp' }, [
        el('h4', { text: 'Responsibilities' }),
        el('ul', { class: 'details' }, p.details.map((d) => el('li', { text: d }))),
      ]),
    ]),
  ]),
])));

// ---------- modal ----------
const modal = $('#modal');
let modalProject = null;
let modalImg = 0;
function showImg(i) {
  const imgs = modalProject.images;
  modalImg = (i + imgs.length) % imgs.length;
  $('#modal-img').src = `/img/${imgs[modalImg]}`;
  $('#modal-img').alt = `${modalProject.name} screenshot ${modalImg + 1} of ${imgs.length}`;
  [...$('#modal-dots').children].forEach((d, k) => d.classList.toggle('on', k === modalImg));
}
function openModal(i) {
  const p = projects[i];
  modalProject = p;
  $('#modal-title').textContent = p.name;
  $('#modal-meta').textContent = p.date;
  $('#modal-facts').replaceChildren(...[['Publisher', p.client], ['Role', p.role], ['Platforms', p.platforms]]
    .flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));
  $('#modal-desc').textContent = p.description;
  $('#modal-details').replaceChildren(...p.details.map((d) => el('li', { text: d })));
  $('#modal-dots').replaceChildren(...p.images.map((_, k) => el('button', { type: 'button', 'aria-label': `Screenshot ${k + 1}`, onclick: () => showImg(k) })));
  modal.querySelector('.modal-media').classList.toggle('single', p.images.length < 2);
  showImg(0);
  modal.showModal();
}
$('.modal-close').addEventListener('click', () => modal.close());
$('.nav-btn.prev').addEventListener('click', () => showImg(modalImg - 1));
$('.nav-btn.next').addEventListener('click', () => showImg(modalImg + 1));
modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
modal.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') showImg(modalImg - 1);
  if (e.key === 'ArrowRight') showImg(modalImg + 1);
});
let touchX = null;
modal.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
modal.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  if (Math.abs(dx) > 40) showImg(modalImg + (dx < 0 ? 1 : -1));
  touchX = null;
});

// ---------- 3D or 2D ----------
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const hasWebgl = webglAvailable();
const pref = params.has('lite') ? 'off' : params.has('3d') ? 'on' : localStorage.getItem('portfolio-3d');
const toggle = $('.toggle-3d');
if (!hasWebgl) toggle.hidden = true;

const anchors = [...document.querySelectorAll('[data-cam]')];
const navLinks = [...document.querySelectorAll('.nav nav a')];
const hud = $('.hud');
const progressBar = $('.progress span');
let scene3d = null;

let is3d = false;
let sceneLoading = null;

// Switches views in place (no reload), keeping the reader on the same section.
function setMode(on, remember) {
  on = on && hasWebgl;
  if (remember) localStorage.setItem('portfolio-3d', on ? 'on' : 'off');
  const keep = currentAnchor();
  is3d = on;
  document.documentElement.classList.toggle('no-3d', !on);
  // The label names what the button switches to.
  toggle.textContent = on ? '2D' : '3D';
  toggle.title = on ? 'Switch to the lighter 2D view' : 'Switch to the 3D view';
  if (scene3d) scene3d.setEnabled(on);
  if (on && !scene3d && !sceneLoading) {
    sceneLoading = import('./scene.js')
      .then(({ createScene }) => {
        scene3d = createScene($('#scene'), { projects, mobile, reducedMotion, onSelect: openModal });
        scene3d.setEnabled(is3d);
        onScroll();
      })
      .catch((err) => {
        console.warn('3D scene failed, using 2D layout', err);
        toggle.hidden = true;
        is3d = false;
        document.documentElement.classList.add('no-3d');
      });
  }
  // Layout heights differ between modes: re-measure and scroll back to the same section.
  measure();
  if (keep) keep.scrollIntoView({ behavior: 'instant', block: keep.offsetHeight > innerHeight ? 'start' : 'center' });
  onScroll();
}
function currentAnchor() {
  if (!centers.length) return null;
  const y = window.scrollY + window.innerHeight / 2;
  let best = null, dist = Infinity;
  anchors.forEach((a, i) => { const d = Math.abs(centers[i] - y); if (d < dist) { dist = d; best = a; } });
  return window.scrollY < 10 ? null : best;
}
toggle.addEventListener('click', () => setMode(!is3d, true));

let centers = [];
function measure() {
  centers = anchors.map((a) => {
    const r = a.getBoundingClientRect();
    return r.top + window.scrollY + r.height / 2;
  });
}

let ticking = false;
function onScroll() {
  ticking = false;
  const y = window.scrollY + window.innerHeight / 2;
  let i = 0;
  while (i < centers.length - 1 && centers[i + 1] <= y) i++;
  const a = anchors[i];
  const b = anchors[Math.min(i + 1, anchors.length - 1)];
  const span = centers[i + 1] - centers[i];
  const t = i >= centers.length - 1 || y <= centers[0] ? 0 : (y - centers[i]) / span;
  const nearest = t < 0.5 ? a : b;
  const projIndex = nearest.dataset.index !== undefined ? Number(nearest.dataset.index) : -1;

  if (scene3d) {
    scene3d.goTo(a.dataset.cam, b.dataset.cam, t);
    scene3d.setActive(projIndex >= 0 ? projIndex : (a.dataset.cam === 'work' ? 0 : -1));
  }

  hud.classList.toggle('show', projIndex >= 0);
  if (projIndex >= 0) {
    $('.hud-index').textContent = String(projIndex + 1).padStart(2, '0');
    $('.hud-name').textContent = projects[projIndex].name;
  }
  const max = document.documentElement.scrollHeight - window.innerHeight;
  progressBar.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;

  const sectionId = nearest.closest('#work') ? 'work' : nearest.id;
  navLinks.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === `#${sectionId}`));
}
window.addEventListener('scroll', () => {
  if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
}, { passive: true });
window.addEventListener('resize', () => { measure(); onScroll(); });
window.addEventListener('load', () => { measure(); onScroll(); });
measure();
setMode(pref !== 'off', false);
// Content is rendered by JS, so honour a deep link like #work once it exists.
if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: 'instant' });

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}
