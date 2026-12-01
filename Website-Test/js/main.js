(() => {
  'use strict';

  const DICT = window.EMBER_I18N;
  const STORAGE_KEY = 'ember-lang';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const nav = $('#nav');
  const menu = $('#menu');
  const burger = $('.burger');
  const coaches = $$('.coach');
  const filterStatus = $('#filter-status');
  const form = $('#lead');
  const done = $('#done');
  const summary = $('#summary');
  const coachSelect = $('#f-coach');
  const planSelect = $('#f-plan');
  const pickbar = $('#pickbar');
  const fields = {
    name: $('#f-name'),
    phone: $('#f-phone'),
    email: $('#f-email'),
    consent: $('#f-consent')
  };

  let lang = 'en';
  let sent = null; // details shown on the "thank you" screen
  let summaryOpen = false; // the error list at the top of the form

  const t = (key, vars = {}) => {
    const text = DICT[lang][key] ?? DICT.en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
  };

  /* ---------- Language ---------- */
  function setLanguage(next) {
    lang = DICT[next] ? next : 'en';
    document.documentElement.lang = lang;

    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, key] = pair.split(':');
        el.setAttribute(attr, t(key));
      });
    });
    $$('[data-lang]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang)));

    Object.values(fields).forEach(paintError);
    renderSummary();
    filterStatus.textContent = '';
    renderPicks();
    renderDone();

    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* storage may be blocked */ }
  }

  $$('[data-lang]').forEach((btn) => btn.addEventListener('click', () => setLanguage(btn.dataset.lang)));

  /* ---------- Mobile menu ---------- */
  const menuIsOpen = () => nav.classList.contains('is-open');

  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
  }

  burger.addEventListener('click', () => {
    setMenu(!menuIsOpen());
    // The links sit before the button in the page, so move focus into them.
    if (menuIsOpen()) $('a', menu).focus();
  });
  $$('a', menu).forEach((link) => link.addEventListener('click', () => setMenu(false)));
  nav.addEventListener('focusout', (e) => {
    const next = e.relatedTarget;
    if (menuIsOpen() && next && next !== burger && !menu.contains(next)) setMenu(false);
  });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuIsOpen()) {
      setMenu(false);
      burger.focus();
    }
  });
  window.matchMedia('(min-width: 941px)').addEventListener('change', () => setMenu(false));

  /* ---------- Moving ticker ---------- */
  const tickerToggle = $('.ticker-toggle');
  tickerToggle.addEventListener('click', () => {
    const paused = tickerToggle.getAttribute('aria-pressed') !== 'true';
    tickerToggle.setAttribute('aria-pressed', String(paused));
    tickerToggle.parentElement.classList.toggle('is-paused', paused);
  });

  /* ---------- Coach filter ---------- */
  function setFilter(filter) {
    $$('[data-filter]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.filter === filter)));
    coaches.forEach((card) => {
      card.hidden = filter !== 'all' && !card.dataset.tags.split(' ').includes(filter);
    });
    filterStatus.textContent = t('trainers.shown', { n: coaches.filter((card) => !card.hidden).length });
  }

  $$('[data-filter]').forEach((btn) => btn.addEventListener('click', () => setFilter(btn.dataset.filter)));
  $$('[data-pick-filter]').forEach((link) => link.addEventListener('click', () => setFilter(link.dataset.pickFilter)));

  /* ---------- Coach and plan selection ---------- */
  // The two <select> elements are the single source of truth for what is picked.
  function renderPicks() {
    coaches.forEach((card) => {
      const picked = card.dataset.coach === coachSelect.value;
      const button = $('.coach__pick', card);
      card.classList.toggle('is-picked', picked);
      button.setAttribute('aria-pressed', String(picked));
      $('span', button).textContent = t(picked ? 'trainers.picked' : 'trainers.pick');
    });

    const parts = [];
    if (coachSelect.value) parts.push(coachSelect.selectedOptions[0].textContent);
    if (planSelect.value) parts.push(t(`form.${planSelect.value}`));
    $('#pickbar-text').textContent = parts.join(' · ');
    pickbar.hidden = parts.length === 0 || sent !== null;
    placePickbar();
  }

  // Hide the floating bar once the form (and everything below it) is on screen.
  function placePickbar() {
    const formReached = $('#contact').getBoundingClientRect().top < window.innerHeight * 0.65;
    pickbar.classList.toggle('is-away', formReached);
    // Reserves room at the bottom so the bar never covers the focused control.
    document.documentElement.classList.toggle('has-pickbar', !pickbar.hidden && !formReached);
  }

  coaches.forEach((card) => {
    $('.coach__pick', card).addEventListener('click', () => {
      const id = card.dataset.coach;
      const next = coachSelect.value === id ? '' : id;
      if (sent) showForm();
      coachSelect.value = next;
      renderPicks();
    });
  });

  $$('[data-pick-plan]').forEach((link) => {
    link.addEventListener('click', () => {
      if (sent) showForm();
      planSelect.value = link.dataset.pickPlan;
      renderPicks();
    });
  });

  coachSelect.addEventListener('change', renderPicks);
  planSelect.addEventListener('change', renderPicks);
  $('#pickbar-clear').addEventListener('click', () => {
    coachSelect.value = '';
    planSelect.value = '';
    renderPicks();
  });

  /* ---------- Current section in the menu ---------- */
  const sectionLinks = $$('a', menu).map((link) => ({ link, section: $(link.getAttribute('href')) }));

  function markCurrent() {
    const line = window.innerHeight * 0.4;
    const current = sectionLinks.filter(({ section }) => section.getBoundingClientRect().top <= line).pop();
    sectionLinks.forEach((item) => {
      if (item === current) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    });
  }

  let frame = 0;
  function onViewportChange() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      placePickbar();
      markCurrent();
    });
  }

  window.addEventListener('scroll', onViewportChange, { passive: true });
  window.addEventListener('resize', onViewportChange);

  /* ---------- Request form ---------- */
  const method = () => $('input[name="method"]:checked', form).value;
  const activeFields = () => ['name', method(), 'consent'];

  const RULES = {
    name: () => (fields.name.value.trim().length >= 2 ? '' : 'err.name'),
    phone: () => {
      const value = fields.phone.value.trim();
      const digits = value.replace(/\D/g, '').length;
      return /^\+?[\d\s().-]+$/.test(value) && digits >= 9 && digits <= 15 ? '' : 'err.phone';
    },
    email: () => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(fields.email.value.trim()) ? '' : 'err.email'),
    consent: () => (fields.consent.checked ? '' : 'err.consent')
  };

  function paintError(input) {
    const key = input.dataset.error || '';
    const box = $(`#${input.getAttribute('aria-describedby')}`);
    box.textContent = key ? t(key) : '';
    box.hidden = !key;
    if (key) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function setError(id, key) {
    fields[id].dataset.error = key;
    paintError(fields[id]);
  }

  function renderSummary() {
    const invalid = summaryOpen ? activeFields().filter((id) => fields[id].dataset.error) : [];
    summaryOpen = invalid.length > 0;
    summary.hidden = !summaryOpen;
    $('#summary-list').replaceChildren(...invalid.map((id) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${fields[id].id}`;
      link.textContent = t(fields[id].dataset.error);
      link.addEventListener('click', (e) => {
        e.preventDefault();
        fields[id].focus();
      });
      item.append(link);
      return item;
    }));
  }

  function showMethod() {
    $$('[data-method]', form).forEach((field) => { field.hidden = field.dataset.method !== method(); });
    setError('phone', '');
    setError('email', '');
    renderSummary();
  }

  $$('input[name="method"]', form).forEach((radio) => radio.addEventListener('change', showMethod));

  let pointerDown = false;
  document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
  ['pointerup', 'pointercancel'].forEach((type) => {
    document.addEventListener(type, () => { pointerDown = false; }, true);
  });

  Object.entries(fields).forEach(([id, input]) => {
    // Once a field shows an error, re-check it while the person fixes it.
    input.addEventListener(id === 'consent' ? 'change' : 'input', () => {
      if (!input.dataset.error) return;
      setError(id, RULES[id]());
      if (id === 'consent') renderSummary();
    });
    if (id === 'consent') return;

    // Check a filled-in field when the person leaves it.
    input.addEventListener('blur', () => {
      const check = () => {
        if (sent || !input.value.trim() || input.closest('[hidden]')) return;
        setError(id, RULES[id]());
        renderSummary();
      };
      // Wait for the click to finish, so a new error line cannot move its target away.
      if (pointerDown) document.addEventListener('pointerup', () => setTimeout(check), { once: true });
      else check();
    });
  });

  function renderDone() {
    if (!sent) return;
    $('#done-title').textContent = t('done.title', { name: sent.name });
    $('#done-text').textContent = t(`done.${sent.method}`, { contact: sent.contact });
  }

  function showForm() {
    sent = null;
    summaryOpen = false;
    form.reset();
    Object.keys(fields).forEach((id) => setError(id, ''));
    showMethod();
    done.hidden = true;
    form.hidden = false;
    renderPicks();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const active = activeFields();
    active.forEach((id) => setError(id, RULES[id]()));
    const invalid = active.filter((id) => fields[id].dataset.error);
    summaryOpen = invalid.length > 1;
    renderSummary();
    if (invalid.length) {
      // Several problems: go to the list. A single one: go straight to the field.
      (summaryOpen ? summary : fields[invalid[0]]).focus();
      return;
    }

    // Portfolio demo: the request is only shown back to the visitor.
    // To deliver real leads, send `new FormData(form)` to a backend or form service here.
    sent = { name: fields.name.value.trim(), method: method(), contact: fields[method()].value.trim() };
    renderDone();
    form.hidden = true;
    done.hidden = false;
    renderPicks();
    done.focus({ preventScroll: true });
    done.scrollIntoView({ block: 'center' });
  });

  $('#again').addEventListener('click', () => {
    showForm();
    fields.name.focus();
  });

  form.noValidate = true;
  $('button[type="submit"]', form).disabled = false;

  /* ---------- Reveal on scroll ---------- */
  const revealed = $$('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    revealed.forEach((el) => observer.observe(el));
    // Keyboard users must never land on a block that is still invisible.
    document.addEventListener('focusin', (e) => e.target.closest('[data-reveal]')?.classList.add('is-in'));
  } else {
    revealed.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------- Start ---------- */
  let saved = 'en';
  try { saved = localStorage.getItem(STORAGE_KEY) || 'en'; } catch (e) { /* storage may be blocked */ }
  showMethod();
  setLanguage(saved);
  markCurrent();
})();
