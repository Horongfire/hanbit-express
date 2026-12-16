/* Hanbit Express, the route film: chapter buttons, and the clock, distance and
   route rail that ride on the film. The film itself lives in film.js. */
(() => {
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- chapter buttons travel through the film ---------- */
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (!go || !window.film) return;
    e.preventDefault();
    window.film.jump(go.dataset.go, 0.3);
  });

  /* ---------- the route: 17:40 in Seoul to 20:17 in Busan over the whole film ---------- */
  const plan = JSON.parse($('#filmPlan').textContent);
  const total = plan.reduce((n, s) => n + s.len, 0);
  const DEPART = 17 * 60 + 40, ARRIVE = 20 * 60 + 17, KM = 417;
  const stops = [...document.querySelectorAll('.stop')];
  stops.forEach((el) => el.style.setProperty('--at', el.dataset.at));
  const clock = $('#clock'), km = $('#km'), fill = $('#routeFill'), train = $('#routeTrain'), route = $('.route');
  const phone = matchMedia('(max-width: 48rem)');

  function paint(p) {
    const min = Math.round(DEPART + (ARRIVE - DEPART) * p);
    clock.textContent = `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
    km.textContent = Math.round(KM * p);
    const r = route.getBoundingClientRect();
    if (phone.matches) {
      fill.style.transform = `scaleX(${p})`;
      train.style.transform = `translateX(${p * r.width}px)`;
    } else {
      fill.style.transform = `scaleY(${p})`;
      train.style.transform = `translateY(${p * r.height}px)`;
    }
    stops.forEach((el) => el.classList.toggle('passed', p >= Number(el.dataset.at) - 0.002));
  }
  paint(0);
  if (window.film) window.film.on((pos) => paint(clamp(pos / total, 0, 1)));
})();
