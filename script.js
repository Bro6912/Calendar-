'use strict';

/* ---------- Settings ---------- */

const EVENTS_KEY = 'calendar.events';
const THEME_KEY = 'calendar.theme';
const SYSTEM_KEY = 'calendar.system';
const LANGUAGE_KEY = 'calendar.bsLanguage';
const CORRECTIONS_KEY = 'calendar.bsCorrections';
const YEAR_NOTICE_KEY = 'calendar.bsYearNotice';
const MAX_CHIPS = 3;            // events shown in a day before "2 more"
const ALL_DAY_REMINDER_HOUR = 9; // all-day events count as starting at 9:00
const DAY_MS = 24 * 60 * 60 * 1000;

const EVENT_COLORS = [
  { name: 'Blue', hue: 250 },
  { name: 'Green', hue: 150 },
  { name: 'Yellow', hue: 90 },
  { name: 'Red', hue: 25 },
  { name: 'Purple', hue: 310 },
];

const $ = (id) => document.getElementById(id);

/* ---------- Dates ----------
   Dates are kept as "YYYY-MM-DD" text in local time. (toISOString would
   convert to UTC and could land on the wrong day.) */

const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const format = (date, options) => new Intl.DateTimeFormat('en', options).format(date);
const adDate = (key) => format(fromKey(key), { month: 'long', day: 'numeric', year: 'numeric' });

function bsDate(key) {
  const bs = adToBs(key);
  return bs ? `${bs.day} ${BS_MONTHS[bs.month]} ${bs.year} BS` : '';
}

// A date in words, in whichever calendar is on screen.
function longDate(key) {
  if (system === 'bs' && adToBs(key)) return `${format(fromKey(key), { weekday: 'long' })}, ${bsDate(key)}`;
  return format(fromKey(key), { weekday: 'long', month: 'long', day: 'numeric' });
}

function formatTime(time) {
  const [h, m] = time.split(':').map(Number);
  return format(new Date(2000, 0, 1, h, m), { hour: 'numeric', minute: '2-digit' });
}

function timeRange(ev) {
  if (!ev.start) return 'All day';
  return ev.end ? `${formatTime(ev.start)} to ${formatTime(ev.end)}` : formatTime(ev.start);
}

/* ---------- State and storage ---------- */

useBsCorrections(loadCorrections());

let events = loadEvents();
let selected = toKey(new Date());
let system = loadSystem(); // 'ad' or 'bs': which calendar is on screen
let bsLanguage = loadLanguage(); // 'en' or 'ne': how BS dates are written
let shownToday = selected;
let editingId = null;
let draggedId = null;

function loadCorrections() {
  try {
    return JSON.parse(localStorage.getItem(CORRECTIONS_KEY)) ?? {};
  } catch {
    return {};
  }
}

function loadLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === 'ne' ? 'ne' : 'en';
  } catch {
    return 'en';
  }
}

// True when the page itself is written in Nepali.
const inNepali = () => system === 'bs' && bsLanguage === 'ne';

// BS numbers and month names in the chosen language.
const bsNumber = (n) => (bsLanguage === 'ne' ? toNepaliDigits(n) : String(n));
const bsMonthName = (month) => (bsLanguage === 'ne' ? BS_MONTHS_NE : BS_MONTHS)[month];

function loadSystem() {
  try {
    return localStorage.getItem(SYSTEM_KEY) === 'bs' ? 'bs' : 'ad';
  } catch {
    return 'ad';
  }
}

function isEvent(ev) {
  return ev && typeof ev.id === 'string' && typeof ev.title === 'string'
    && typeof ev.start === 'string' && /^\d{4}-\d\d-\d\d$/.test(ev.date);
}

function loadEvents() {
  try {
    const data = JSON.parse(localStorage.getItem(EVENTS_KEY));
    return Array.isArray(data) ? data.filter(isEvent) : [];
  } catch {
    return [];
  }
}

function saveEvents() {
  try {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  } catch {
    showToast('Your browser blocked saving. Changes will be lost when you close this page.');
  }
}

function eventsOn(key) {
  // All-day events have an empty start, so they sort first.
  return events
    .filter((ev) => ev.date === key)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/* ---------- Drawing the page ---------- */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Everything the page needs to know about the month holding the selected day.
function currentMonth() {
  if (system === 'bs') {
    const { year, month } = adToBs(selected);
    const length = bsDaysInMonth(year, month);
    const first = fromKey(bsToAd({ year, month, day: 1 }));
    const last = fromKey(bsToAd({ year, month, day: length }));
    const crossesYear = first.getFullYear() !== last.getFullYear();
    const from = format(first, crossesYear ? { month: 'long', year: 'numeric' } : { month: 'long' });
    const range = `${from} to ${format(last, { month: 'long', year: 'numeric' })}`;
    return {
      first,
      length,
      title: `${bsMonthName(month)} ${bsNumber(year)}`,
      subtitle: (bsLanguage === 'ne' ? `${BS_MONTHS[month]} ${year}, ` : '') + range + estimateNote(year),
    };
  }

  const date = fromKey(selected);
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const from = adToBs(toKey(first));
  const to = adToBs(toKey(last));
  const fromYear = from && to && from.year !== to.year ? ` ${from.year}` : '';
  return {
    first,
    length: last.getDate(),
    title: format(first, { month: 'long', year: 'numeric' }),
    subtitle: from && to
      ? `${BS_MONTHS[from.month]}${fromYear} to ${BS_MONTHS[to.month]} ${to.year} BS${estimateNote(to.year)}`
      : '',
  };
}

const estimateNote = (bsYear) => (isBsConfirmed(bsYear) ? '' : ' (estimated)');

function render() {
  const month = currentMonth();
  const isBs = system === 'bs';
  const nepali = isBs && bsLanguage === 'ne'; // the page is written in Nepali
  document.documentElement.dataset.system = system; // picks the color set in style.css
  $('monthTitle').textContent = month.title;
  $('monthTitle').lang = nepali ? 'ne' : 'en';
  $('monthSubtitle').textContent = month.subtitle;
  $('adBtn').setAttribute('aria-pressed', !isBs);
  $('bsBtn').setAttribute('aria-pressed', isBs);
  // Hidden in AD, but it keeps its space so the page doesn't shift.
  $('languageBtn').style.visibility = isBs ? 'visible' : 'hidden';
  $('languageBtn').textContent = nepali ? 'English' : 'नेपाली';
  $('languageBtn').lang = nepali ? 'en' : 'ne';
  $('weekdays').lang = nepali ? 'ne' : 'en';
  $('weekdays').replaceChildren(...WEEKDAYS_NE_SHORT.map((name, i) =>
    // 2 January 2000 was a Sunday.
    el('span', '', nepali ? name : format(new Date(2000, 0, 2 + i), { weekday: 'short' }))));
  renderGrid(month);
  renderSheet();
}

function renderGrid({ first, length }) {
  const grid = $('grid');
  grid.classList.toggle('bs', system === 'bs');
  grid.classList.toggle('nepali', system === 'bs' && bsLanguage === 'ne');
  const offset = first.getDay();
  const cellCount = Math.ceil((offset + length) / 7) * 7;

  const cells = [];
  for (let i = 0; i < cellCount; i++) {
    const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() - offset + i);
    cells.push(buildDay(date, i < offset || i >= offset + length));
  }
  grid.replaceChildren(...cells);

  // Only the selected day is a Tab stop; arrow keys move between days.
  grid.querySelector('.selected .day-number').tabIndex = 0;
}

function buildDay(date, outside) {
  const key = toKey(date);
  const list = eventsOn(key);

  const cell = el('div', 'day');
  cell.dataset.date = key;
  cell.classList.toggle('outside', outside);
  cell.classList.toggle('saturday', date.getDay() === 6);
  cell.classList.toggle('today', key === shownToday);
  cell.classList.toggle('selected', key === selected);

  // The other calendar's day sits small in the corner.
  const bs = adToBs(key);
  const adDay = date.getDate();
  const bsDay = bs ? bsNumber(bs.day) : '';
  const showBs = system === 'bs' && bs;

  const number = el('button', 'day-number', showBs ? bsDay : adDay);
  number.type = 'button';
  number.tabIndex = -1;
  const count = list.length === 1 ? '1 event' : `${list.length} events`;
  const holiday = holidayOn(key);
  const holidayText = holiday ? holidayNames(holiday).join(', ') : '';
  number.setAttribute('aria-label', [longDate(key), holidayText, count].filter(Boolean).join(', '));
  number.setAttribute('aria-pressed', key === selected);
  if (key === shownToday) number.setAttribute('aria-current', 'date');
  const top = el('div', 'day-top');
  const other = el('span', 'day-other', showBs ? adDay : bsDay);
  other.setAttribute('aria-hidden', 'true');
  top.append(number, other);
  cell.append(top);

  let room = MAX_CHIPS;
  if (holiday) {
    cell.classList.toggle('holiday', holiday.type === 'everyone');
    const label = el('span', 'festival', holidayNames(holiday)[0].replace(/ \(.*/, ''));
    label.title = holidayText;
    label.lang = inNepali() ? 'ne' : 'en';
    label.setAttribute('aria-hidden', 'true'); // already in the day's own label
    cell.append(label);
    room -= 1;
  }

  const visible = list.length > room ? list.slice(0, room - 1) : list;
  visible.forEach((ev) => cell.append(buildChip(ev)));
  if (visible.length < list.length) {
    cell.append(el('span', 'more', `${list.length - visible.length} more`));
  }
  return cell;
}

const holidayNames = (holiday) => holiday.names.map(([en, ne]) => (inNepali() ? ne : en));

function buildChip(ev) {
  const chip = el('button', 'chip');
  chip.type = 'button';
  chip.draggable = true;
  chip.dataset.id = ev.id;
  chip.style.setProperty('--c', ev.color);
  chip.title = `${ev.title}, ${timeRange(ev)}`;
  if (ev.start) chip.append(el('span', 'chip-time', formatTime(ev.start).replace(':00', '')));
  chip.append(el('span', 'chip-title', ev.title));
  return chip;
}

function renderSheet() {
  const date = fromKey(selected);
  const bs = adToBs(selected);
  const isBs = system === 'bs';
  const nepali = isBs && bsLanguage === 'ne';
  $('leaf').lang = nepali ? 'ne' : 'en';
  $('leafWeekday').textContent = nepali ? WEEKDAYS_NE[date.getDay()] : format(date, { weekday: 'long' });
  $('leafNumber').textContent = isBs ? bsNumber(bs.day) : date.getDate();
  $('leafMonth').textContent = isBs
    ? `${bsMonthName(bs.month)} ${bsNumber(bs.year)}`
    : format(date, { month: 'long', year: 'numeric' });
  $('leafOther').textContent = isBs ? adDate(selected) : bsDate(selected);

  const holiday = holidayOn(selected);
  $('festivals').lang = nepali ? 'ne' : 'en';
  $('festivals').className = holiday?.type === 'everyone' ? 'festivals day-off' : 'festivals';
  $('festivals').replaceChildren(...(holiday ? holidayNames(holiday).map((name) => el('li', '', name)) : []));
  $('festivalNote').hidden = true;
  if (holiday && holiday.type !== 'festival') {
    $('festivalNote').hidden = false;
    $('festivalNote').textContent = holiday.type === 'everyone' ? 'Public holiday' : 'Holiday for some people or places';
  } else if (bs && bs.year > HOLIDAYS_LAST_YEAR) {
    $('festivalNote').hidden = false;
    $('festivalNote').textContent = `Festivals for ${bs.year} BS aren't added yet.`;
  }

  const list = eventsOn(selected);
  $('agendaEmpty').hidden = list.length > 0;
  $('agendaList').replaceChildren(...list.map((ev) => {
    const button = el('button', 'agenda-item');
    button.type = 'button';
    button.dataset.id = ev.id;
    button.style.setProperty('--c', ev.color);
    button.append(el('span', 'agenda-title', ev.title), el('span', 'agenda-time', timeRange(ev)));
    if (ev.notes) button.append(el('span', 'agenda-notes', ev.notes));
    const item = el('li');
    item.append(button);
    return item;
  }));
}

/* ---------- Moving around ---------- */

function selectDay(key) {
  const changed = key !== selected;
  if (changed) tearLeaf();
  selected = key;
  if (system === 'bs' && !adToBs(key)) {
    setSystem('ad');
    showToast(`Switched to AD. Nepali dates cover ${BS_FIRST_YEAR} to ${BS_LAST_YEAR} BS.`);
    return;
  }
  render();
}

function setSystem(next) {
  if (next === 'bs' && !adToBs(selected)) {
    selected = toKey(new Date());
    showToast(`Nepali dates cover ${BS_FIRST_YEAR} to ${BS_LAST_YEAR} BS, so this shows today.`);
  }
  system = next;
  try { localStorage.setItem(SYSTEM_KEY, next); } catch { /* the choice just won't be remembered */ }
  render();
}

function changeMonth(step) {
  if (system === 'bs') return changeBsMonth(step);
  const date = fromKey(selected);
  const target = new Date(date.getFullYear(), date.getMonth() + step, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const day = Math.min(date.getDate(), lastDay);
  selectDay(toKey(new Date(target.getFullYear(), target.getMonth(), day)));
}

function changeBsMonth(step) {
  const bs = adToBs(selected);
  const count = bs.year * 12 + bs.month + step;
  const year = Math.floor(count / 12);
  const month = count % 12;
  if (year < BS_FIRST_YEAR || year > BS_LAST_YEAR) {
    showToast(`Nepali dates cover ${BS_FIRST_YEAR} to ${BS_LAST_YEAR} BS.`);
    return;
  }
  selectDay(bsToAd({ year, month, day: Math.min(bs.day, bsDaysInMonth(year, month)) }));
}

// The old page of the pad drops away and shows the new day underneath.
function tearLeaf() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.torn').forEach((n) => n.remove());
  const leaf = $('leaf');
  const old = leaf.cloneNode(true);
  old.removeAttribute('id');
  old.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  old.classList.add('torn');
  old.setAttribute('aria-hidden', 'true');
  old.style.background = getComputedStyle(leaf).backgroundColor;
  leaf.after(old);
  old.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: 'rotate(7deg) translateY(12%)', opacity: 1, offset: 0.4 },
      { transform: 'rotate(16deg) translateY(130%)', opacity: 0 },
    ],
    { duration: 380, easing: 'ease-in' }
  ).onfinish = () => old.remove();
}

$('prevBtn').addEventListener('click', () => changeMonth(-1));
$('nextBtn').addEventListener('click', () => changeMonth(1));
$('todayBtn').addEventListener('click', () => selectDay(toKey(new Date())));
$('adBtn').addEventListener('click', () => setSystem('ad'));
$('bsBtn').addEventListener('click', () => setSystem('bs'));
$('languageBtn').addEventListener('click', () => {
  bsLanguage = bsLanguage === 'ne' ? 'en' : 'ne';
  try { localStorage.setItem(LANGUAGE_KEY, bsLanguage); } catch { /* the choice just won't be remembered */ }
  render();
});

// Clicking a day selects it; a second quick click adds an event there.
// (The first click redraws the grid, so the browser's own "dblclick" never fires.)
let lastClick = { date: null, time: 0 };

$('grid').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (chip) return openEditor(chip.dataset.id);
  const cell = e.target.closest('.day');
  if (!cell) return;
  const date = cell.dataset.date;
  const hadFocus = e.target.closest('.day-number');
  const isDouble = date === lastClick.date && e.timeStamp - lastClick.time < 400;
  lastClick = { date, time: isDouble ? 0 : e.timeStamp };
  if (isDouble) return openEditor();
  selectDay(date);
  if (hadFocus) focusSelectedDay();
});

function focusSelectedDay() {
  document.querySelector('.day.selected .day-number')?.focus();
}

$('grid').addEventListener('keydown', (e) => {
  if (!e.target.classList.contains('day-number')) return;
  const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (e.key in steps) {
    e.preventDefault();
    const date = fromKey(e.target.closest('.day').dataset.date);
    date.setDate(date.getDate() + steps[e.key]);
    selectDay(toKey(date));
    focusSelectedDay();
  } else if (e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault();
    changeMonth(e.key === 'PageUp' ? -1 : 1);
    focusSelectedDay();
  }
});

$('agendaList').addEventListener('click', (e) => {
  const item = e.target.closest('.agenda-item');
  if (item) openEditor(item.dataset.id);
});

/* ---------- Nepali date picker and converter ---------- */

// Fills a container with year, month and day lists. onChange gets the matching
// AD date whenever the person picks something.
function makeBsPicker(container, onChange) {
  const list = (label) => {
    const wrap = el('label', 'field');
    const select = el('select');
    wrap.append(el('span', '', label), select);
    container.append(wrap);
    return select;
  };
  const year = list('Year (BS)');
  const month = list('Month');
  const day = list('Day');
  for (let y = BS_FIRST_YEAR; y <= BS_LAST_YEAR; y++) year.append(new Option(y, y));
  BS_MONTHS.forEach((name, i) => month.append(new Option(name, i)));

  const fillDays = (wanted) => {
    const count = bsDaysInMonth(Number(year.value), Number(month.value));
    day.replaceChildren(...Array.from({ length: count }, (_, i) => new Option(i + 1, i + 1)));
    day.value = Math.min(wanted, count);
  };

  container.addEventListener('change', () => {
    if (!year.value || !month.value) return; // blank until all three are known
    fillDays(Number(day.value) || 1);
    onChange(bsToAd({ year: Number(year.value), month: Number(month.value), day: Number(day.value) }));
  });

  return {
    // Shows the BS date for an AD date, or blanks if there isn't one.
    set(key) {
      const bs = adToBs(key);
      [...month.options].forEach((option, i) => {
        option.text = bsLanguage === 'ne' ? `${BS_MONTHS[i]} (${BS_MONTHS_NE[i]})` : BS_MONTHS[i];
      });
      year.value = bs ? bs.year : '';
      month.value = bs ? bs.month : '';
      if (bs) fillDays(bs.day);
      else day.replaceChildren();
    },
  };
}

const editorBs = makeBsPicker($('fBsDate'), (key) => { $('fDate').value = key; });
$('fDate').addEventListener('input', () => editorBs.set($('fDate').value));

const converterBs = makeBsPicker($('cBs'), (key) => {
  $('cAd').value = key;
  showConversion();
});
$('cAd').addEventListener('input', () => {
  converterBs.set($('cAd').value);
  showConversion();
});

function showConversion() {
  const key = $('cAd').value;
  const bs = adToBs(key);
  $('cGo').disabled = !bs;
  const nepali = bsLanguage === 'ne';
  $('cResultMain').lang = nepali ? 'ne' : 'en';
  if (!bs) $('cResultMain').textContent = '';
  else if (nepali) $('cResultMain').textContent = `${toNepaliDigits(bs.year)} ${BS_MONTHS_NE[bs.month]} ${toNepaliDigits(bs.day)}, ${WEEKDAYS_NE[fromKey(key).getDay()]}`;
  else $('cResultMain').textContent = bsDate(key);
  $('cResult').textContent = bs
    ? `${format(fromKey(key), { weekday: 'long' })}, ${adDate(key)} is ${bsDate(key)}.`
    : `Choose a date from ${adDate(BS_MIN_KEY)} to ${adDate(BS_MAX_KEY)}.`;
  $('cEstimate').hidden = !bs || isBsConfirmed(bs.year);
}

$('convertBtn').addEventListener('click', () => {
  $('cAd').min = BS_MIN_KEY;
  $('cAd').max = BS_MAX_KEY;
  $('cAd').value = adToBs(selected) ? selected : toKey(new Date());
  converterBs.set($('cAd').value);
  showConversion();
  $('converter').showModal();
});
$('cClose').addEventListener('click', () => $('converter').close());
$('converterForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!adToBs($('cAd').value)) return;
  $('converter').close();
  selectDay($('cAd').value);
});

/* ---------- Correcting a BS year ----------
   Nepal's calendar committee publishes each year shortly before it starts.
   Until then the app uses estimates, and this screen replaces them. */

for (let y = BS_FIRST_YEAR; y <= BS_LAST_YEAR; y++) $('yYear').append(new Option(y, y));
BS_MONTHS.forEach((name) => {
  const select = el('select');
  for (let n = 29; n <= 32; n++) select.append(new Option(n, n));
  const field = el('label', 'field');
  field.append(el('span', '', name), select);
  $('yMonths').append(field);
});
const monthSelects = [...$('yMonths').querySelectorAll('select')];
const enteredMonths = () => monthSelects.map((select) => Number(select.value));

function firstUnconfirmedYear() {
  let year = BS_LAST_CONFIRMED_YEAR + 1;
  while (year < BS_LAST_YEAR && isBsConfirmed(year)) year++;
  return year;
}

function openYearEditor(year = firstUnconfirmedYear()) {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  $('yYear').value = year;
  showYear();
  $('yearEditor').showModal();
}

function showYear() {
  const year = Number($('yYear').value);
  monthSelects.forEach((select, month) => { select.value = bsDaysInMonth(year, month); });
  const corrected = year in bsCorrections;
  $('yReset').hidden = !corrected;
  if (corrected) $('yStatus').textContent = `You have already corrected ${year}.`;
  else if (isBsConfirmed(year)) $('yStatus').textContent = `${year} is already confirmed. Change it only if you're sure it's wrong.`;
  else $('yStatus').textContent = `${year} is an estimate. Run "Update calendar" in the calendar's folder, or enter the days in each month from the official calendar.`;
  showYearTotal();
}

function showYearTotal() {
  const months = enteredMonths();
  const total = months.reduce((a, b) => a + b);
  const valid = isBsYearValid(months);
  $('ySave').disabled = !valid;
  $('yTotal').textContent = valid ? `Total: ${total} days` : `Total: ${total} days. A year has 365 or 366, so check the months.`;
  $('yTotal').classList.toggle('error', !valid);
}

// Moves BS events back onto their BS dates after a year's dates have changed.
function realignEvents() {
  events = events.map((ev) => {
    if (!ev.bs) return ev;
    const day = Math.min(ev.bs.day, bsDaysInMonth(ev.bs.year, ev.bs.month));
    const date = bsToAd({ ...ev.bs, day });
    if (date === ev.date) return ev;
    const moved = { ...ev, date };
    return { ...moved, reminded: hasStarted(moved) };
  });
}

// Saves corrections and realigns events.
function applyCorrections(corrections) {
  const selectedBs = system === 'bs' ? adToBs(selected) : null;
  useBsCorrections(corrections);
  try {
    localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(bsCorrections));
  } catch {
    showToast('Your browser blocked saving. The correction will be lost when you close this page.');
  }
  realignEvents();
  saveEvents();
  if (selectedBs) {
    const day = Math.min(selectedBs.day, bsDaysInMonth(selectedBs.year, selectedBs.month));
    selected = bsToAd({ ...selectedBs, day });
  }
  render();
}

$('correctBtn').addEventListener('click', () => {
  const shown = adToBs($('cAd').value);
  openYearEditor(shown && !isBsConfirmed(shown.year) ? shown.year : undefined);
});
$('yYear').addEventListener('change', showYear);
$('yMonths').addEventListener('change', showYearTotal);
$('yCancel').addEventListener('click', () => $('yearEditor').close());
$('yReset').addEventListener('click', () => {
  const { [$('yYear').value]: removed, ...rest } = bsCorrections;
  applyCorrections(rest);
  $('yearEditor').close();
  showToast(`Removed your correction for ${$('yYear').value} BS.`);
});
$('yearForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const months = enteredMonths();
  if (!isBsYearValid(months)) return;
  applyCorrections({ ...bsCorrections, [$('yYear').value]: months });
  $('yearEditor').close();
  showToast(`Saved ${$('yYear').value} BS.`);
});

// From Chaitra, the last month, ask for the coming year if it's still an
// estimate. Repeats weekly until that year is saved.
function remindAboutYear() {
  const today = toKey(new Date());
  const bs = adToBs(today);
  if (!bs) return;
  const year = isBsConfirmed(bs.year) ? bs.year + 1 : bs.year;
  if (isBsConfirmed(year) || (year > bs.year && bs.month < 11)) return;
  try {
    const last = localStorage.getItem(YEAR_NOTICE_KEY);
    if (last && keyToDayNumber(today) - keyToDayNumber(last) < 7) return;
    localStorage.setItem(YEAR_NOTICE_KEY, today);
  } catch { /* it will just show again next time */ }
  showToast(`BS dates for ${year} are estimates. Run "Update calendar" in the calendar's folder, or enter them yourself.`, 'Enter dates', () => openYearEditor(year), true);
}

/* ---------- Creating, editing, deleting ---------- */

EVENT_COLORS.forEach(({ name, hue }) => {
  const radio = el('input');
  radio.type = 'radio';
  radio.name = 'color';
  radio.value = hue;
  radio.title = name;
  radio.setAttribute('aria-label', name);
  radio.style.setProperty('--c', hue);
  $('fColors').append(radio);
});

function openEditor(id = null) {
  const ev = events.find((item) => item.id === id);
  editingId = ev ? ev.id : null;

  $('editorTitle').textContent = ev ? 'Edit event' : 'Add event';
  $('deleteBtn').hidden = !ev;
  $('fTitle').value = ev?.title ?? '';
  $('fDate').value = ev?.date ?? selected;
  $('fBsDate').hidden = system !== 'bs';
  editorBs.set($('fDate').value);
  $('fStart').value = ev?.start ?? '';
  $('fEnd').value = ev?.end ?? '';
  $('fReminder').value = ev?.reminder ?? '';
  $('fNotes').value = ev?.notes ?? '';
  const color = ev?.color ?? EVENT_COLORS[0].hue;
  document.querySelectorAll('#fColors input').forEach((r) => { r.checked = Number(r.value) === color; });

  $('formError').hidden = true;
  updateFormHints();
  $('editor').showModal();
  $('fTitle').focus();
}

function updateFormHints() {
  $('fEnd').disabled = !$('fStart').value;
  if (!$('fStart').value) $('fEnd').value = '';

  const hint = $('reminderHint');
  hint.hidden = $('fReminder').value === '';
  hint.textContent = 'Reminders appear while this page is open in your browser.'
    + ($('fStart').value ? '' : ' All-day events count as starting at 9:00 AM.');
}
$('fStart').addEventListener('input', updateFormHints);
$('fReminder').addEventListener('change', updateFormHints);

function formProblem(ev) {
  if (!ev.title) return ['Give the event a title.', 'fTitle'];
  if (!$('fDate').checkValidity() || !ev.date) return ['Choose a date between 1900 and 2999.', 'fDate'];
  if (!$('fStart').checkValidity()) return ['Finish the start time, or clear it.', 'fStart'];
  if (!$('fEnd').checkValidity()) return ['Finish the end time, or clear it.', 'fEnd'];
  if (ev.end && ev.end <= ev.start) return ['Set an end time later than the start time.', 'fEnd'];
  return null;
}

$('eventForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const ev = {
    id: editingId ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: $('fTitle').value.trim(),
    date: $('fDate').value,
    start: $('fStart').value,
    end: $('fEnd').value,
    reminder: $('fReminder').value === '' ? null : Number($('fReminder').value),
    color: Number(document.querySelector('#fColors input:checked').value),
    notes: $('fNotes').value.trim(),
  };

  const old = events.find((item) => item.id === ev.id);
  ev.bs = old && old.date === ev.date ? old.bs : bsAnchor(ev.date);

  const problem = formProblem(ev);
  if (problem) {
    $('formError').textContent = problem[0];
    $('formError').hidden = false;
    $(problem[1]).focus();
    return;
  }

  const sameReminder = old && old.date === ev.date && old.start === ev.start && old.reminder === ev.reminder;
  ev.reminded = sameReminder ? old.reminded : hasStarted(ev);

  events = [...events.filter((item) => item.id !== ev.id), ev];
  saveEvents();
  $('editor').close();
  selectDay(ev.date);
  showToast(old ? 'Event saved.' : 'Event added.');

  if (ev.reminder !== null && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
  checkReminders();
});

$('deleteBtn').addEventListener('click', () => {
  const ev = events.find((item) => item.id === editingId);
  $('editor').close();
  if (!ev) return;
  events = events.filter((item) => item.id !== ev.id);
  saveEvents();
  render();
  showToast(`Deleted “${ev.title}”.`, 'Undo', () => {
    events = [...events.filter((item) => item.id !== ev.id), ev];
    saveEvents();
    selectDay(ev.date);
  });
});

$('addBtn').addEventListener('click', () => openEditor());
$('cancelBtn').addEventListener('click', () => $('editor').close());

/* ---------- Dragging events between dates ---------- */

const grid = $('grid');

function clearDrop() {
  document.querySelectorAll('.drop').forEach((n) => n.classList.remove('drop'));
}

grid.addEventListener('dragstart', (e) => {
  const chip = e.target.closest?.('.chip');
  if (!chip) return;
  draggedId = chip.dataset.id;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', chip.title);
  chip.classList.add('dragged');
});

grid.addEventListener('dragover', (e) => {
  const cell = e.target.closest('.day');
  if (!draggedId || !cell) return;
  e.preventDefault(); // this is what allows dropping here
  if (!cell.classList.contains('drop')) {
    clearDrop();
    cell.classList.add('drop');
  }
});

grid.addEventListener('dragleave', (e) => {
  if (!grid.contains(e.relatedTarget)) clearDrop();
});

grid.addEventListener('drop', (e) => {
  const cell = e.target.closest('.day');
  if (!draggedId || !cell) return;
  e.preventDefault();
  const id = draggedId;
  endDrag();
  moveEvent(id, cell.dataset.date);
});

document.addEventListener('dragend', endDrag);

function endDrag() {
  draggedId = null;
  clearDrop();
  document.querySelectorAll('.dragged').forEach((n) => n.classList.remove('dragged'));
}

// Events placed while using BS remember their BS date, so they stay on it if
// that year is corrected later. Events placed in AD keep their AD date.
const bsAnchor = (key) => (system === 'bs' ? adToBs(key) : null);

function moveEvent(id, date) {
  const before = events.find((ev) => ev.id === id);
  if (!before || before.date === date) return;
  const after = { ...before, date, bs: bsAnchor(date) };
  after.reminded = hasStarted(after);
  const swap = (next) => {
    events = events.map((ev) => (ev.id === id ? next : ev));
    saveEvents();
    selectDay(next.date);
  };
  swap(after);
  showToast(`Moved to ${longDate(date)}.`, 'Undo', () => swap(before));
  checkReminders();
}

// Hold a dragged event over an arrow to flip to another month.
[['prevBtn', -1], ['nextBtn', 1]].forEach(([id, step]) => {
  const button = $(id);
  let timer = null;
  const stop = () => {
    clearInterval(timer);
    timer = null;
    button.classList.remove('flip');
  };
  button.addEventListener('dragenter', () => {
    if (!draggedId || timer) return;
    button.classList.add('flip');
    timer = setInterval(() => changeMonth(step), 700);
  });
  button.addEventListener('dragover', (e) => { if (draggedId) e.preventDefault(); });
  button.addEventListener('dragleave', (e) => { if (!button.contains(e.relatedTarget)) stop(); });
  button.addEventListener('drop', (e) => { e.preventDefault(); stop(); endDrag(); });
  document.addEventListener('dragend', stop);
});

/* ---------- Reminders ---------- */

function startOf(ev) {
  const date = fromKey(ev.date);
  const [h, m] = ev.start ? ev.start.split(':').map(Number) : [ALL_DAY_REMINDER_HOUR, 0];
  date.setHours(h, m);
  return date.getTime();
}

// True once the minute the event starts in is over.
function hasStarted(ev) {
  return Date.now() >= startOf(ev) + 60 * 1000;
}

function checkReminders() {
  const now = Date.now();
  const due = events.filter((ev) =>
    typeof ev.reminder === 'number' && !ev.reminded && now >= startOf(ev) - ev.reminder * 60 * 1000);
  if (!due.length) return;

  // Save first, so a reminder is never shown twice.
  due.forEach((ev) => { ev.reminded = true; });
  saveEvents();

  due.forEach((ev) => {
    if (now - startOf(ev) > DAY_MS) return; // too old to be useful
    const missed = hasStarted(ev) ? 'Missed reminder: ' : 'Reminder: ';
    const when = ev.date === toKey(new Date()) ? 'today' : longDate(ev.date);
    const text = `${ev.title}, ${when}, ${ev.start ? timeRange(ev) : 'all day'}`;
    showToast(missed + text, 'Open', () => {
      if (!events.some((item) => item.id === ev.id)) return;
      document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      selectDay(ev.date);
      openEditor(ev.id);
    }, true);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(ev.title, { body: `${when}, ${timeRange(ev)}`, tag: ev.id }); } catch { /* the message on the page is enough */ }
    }
  });
}

function tick() {
  checkReminders();
  // Move the "today" marker when midnight passes.
  const today = toKey(new Date());
  if (today !== shownToday && !draggedId) {
    shownToday = today;
    render();
  }
}
setInterval(tick, 10 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

/* ---------- Messages ---------- */

function showToast(message, actionLabel, action, stay = false) {
  const toast = el('div', 'toast');
  toast.append(el('p', '', message));
  if (action) {
    const button = el('button', '', actionLabel);
    button.type = 'button';
    button.addEventListener('click', () => { toast.remove(); action(); });
    toast.append(button);
  }
  if (stay) {
    const close = el('button', '', 'Dismiss');
    close.type = 'button';
    close.addEventListener('click', () => toast.remove());
    toast.append(close);
  } else {
    document.querySelectorAll('.toast.brief').forEach((n) => n.remove());
    toast.classList.add('brief');
    setTimeout(() => toast.remove(), action ? 8000 : 3000);
  }
  $('toasts').append(toast);
}

/* ---------- Theme ---------- */

function labelThemeButton() {
  $('themeBtn').textContent = document.documentElement.dataset.theme === 'dark' ? 'Light theme' : 'Dark theme';
}

$('themeBtn').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch { /* theme just won't be remembered */ }
  labelThemeButton();
});

/* ---------- Start ---------- */

// Keep other open tabs of the calendar up to date.
window.addEventListener('storage', (e) => {
  if (e.key !== EVENTS_KEY && e.key !== CORRECTIONS_KEY && e.key !== null) return;
  useBsCorrections(loadCorrections());
  events = loadEvents();
  render();
});

labelThemeButton();
realignEvents(); // calendar-updates.js may have changed since the last visit
render();
checkReminders();
remindAboutYear();
