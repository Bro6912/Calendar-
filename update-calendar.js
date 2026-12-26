'use strict';

/* Adds new BS years to the calendar from Mero Miti (https://meromiti.com/api-docs).

   Double-click "Update calendar.cmd" to run it. It needs your own Mero Miti API
   key, which it asks for once and keeps in meromiti-key.txt. Never share or
   publish that file.

   A year is saved to calendar-updates.js only if it passes every check below.
   Otherwise nothing changes. */

const fs = require('fs');
const path = require('path');
const readline = require('readline/promises');

const API = 'https://meromiti.com/api/panchanga';
const inFolder = (name) => path.join(__dirname, name);
const KEY_FILE = inFolder('meromiti-key.txt');
const UPDATES_FILE = inFolder('calendar-updates.js');

// How each festival is written in Nepali, and who gets the day off when it's a
// holiday: 'everyone', 'some', or 'festival' for never a day off. Main ones first.
const FESTIVALS = [
  ['newYear', 'everyone', 'नयाँ वर्ष'],
  ['ghatasthapana', 'everyone', 'घटस्थापना'],
  ['fulpati', 'everyone', 'फूलपाती'],
  ['ashtami', 'everyone', 'महाअष्टमी'],
  ['navami', 'everyone', 'महानवमी'],
  ['dashami', 'everyone', 'विजया दशमी'],
  ['dashain', 'everyone', 'दशैं बिदा', 'पापांकुशा'],
  ['laxmiPuja', 'everyone', 'लक्ष्मी पूजा'],
  ['kagTihar', 'festival', 'काग तिहार'],
  ['kukurTihar', 'festival', 'कुकुर तिहार'],
  ['bhaiTika', 'everyone', 'भाइटीका', 'भाई टिका'],
  ['gobardhan', 'everyone', 'गोवर्धन पूजा'],
  ['gaiTihar', 'everyone', 'गाई तिहार', 'गाईगोरु पूजा'],
  ['mhaPuja', 'everyone', 'म्हपूजा'],
  ['tihar', 'everyone', 'तिहार बिदा', 'किजा पूजा'],
  ['chhath', 'everyone', 'छठ पर्व'],
  ['labourDay', 'everyone', 'अन्तर्राष्ट्रिय श्रमिक दिवस'],
  ['buddha', 'everyone', 'बुद्ध जयन्ती'],
  ['republic', 'everyone', 'गणतन्त्र दिवस'],
  ['constitution', 'everyone', 'संविधान दिवस'],
  ['prithvi', 'everyone', 'पृथ्वी जयन्ती'],
  ['martyrs', 'everyone', 'शहीद दिवस'],
  ['democracy', 'everyone', 'प्रजातन्त्र दिवस'],
  ['peoplesWar', 'everyone', 'जनयुद्ध दिवस'],
  ['womensDay', 'some', 'नारी दिवस', 'अन्तर्राष्ट्रिय नारी दिवस', 'अन्तर्राष्ट्रिय महिला दिवस'],
  ['eidFitr', 'everyone', 'ईद उल फित', 'इद उल फित'],
  ['eidAdha', 'everyone', 'बकर ईद', 'बकर इद', 'बक्र ईद', 'ईद उल अ', 'ईल उद अधा'],
  ['janaiPurnima', 'everyone', 'जनै पूर्णिमा'],
  ['rakshaBandhan', 'everyone', 'रक्षा बन्धन'],
  ['janmashtami', 'everyone', 'श्रीकृष्ण जन्माष्टमी'],
  ['maghe', 'everyone', 'माघे संक्रान्ति'],
  ['shivaratri', 'everyone', 'महाशिवरात्र'],
  ['ramNavami', 'everyone', 'श्री राम नवमी', 'राम नवमी'],
  ['christmas', 'everyone', 'क्रिसमस'],
  ['tamuLhosar', 'everyone', 'तमु ल्हो'],
  ['sonamLhosar', 'everyone', 'सोनाम ल्हो'],
  ['gyalpoLhosar', 'everyone', 'ग्याल्पो ल्हो'],
  ['ubhauli', 'everyone', 'उभौली'],
  ['udhauli', 'everyone', 'उधौली', 'उँधौली'],
  ['yomari', 'everyone', 'योमरी पुन्हि', 'यमरि पुन्हि', 'यमरी पुन्हि'],
  ['holiHill', 'some', 'फागु पूर्णिमा (पहाडी'],
  ['holiTerai', 'some', 'फागु पूर्णिमा (तराइ', 'फागु पूर्णिमा (तराई'],
  ['gaiJatra', 'some', 'गाईजात्रा', 'सापारु'],
  ['teej', 'some', 'हरितालिका तीज'],
  ['gaura', 'some', 'गौरा पर्व'],
  ['indraJatra', 'some', 'इन्द्रजात्रा'],
  ['jitiya', 'some', 'जितिया पर्व'],
  ['ghodeJatra', 'some', 'घोडे जात्रा'],
  ['bhotoJatra', 'some', 'भोटो जात्रा'],
  ['saraswati', 'some', 'सरस्वती पूजा', 'वसन्तपञ्चमी व्रत (सरस्वती'],
  ['guruNanak', 'some', 'गुरु नानक'],
  ['phalgunanda', 'some', 'महागुरु फाल्गुनन्द'],
  ['disability', 'some', 'अन्तर्राष्ट्रिय अपाङ्ग'],
  ['bagmatiLanguage', 'some', 'प्रदेश सरकारको सरकारी कामकाजको भाषा'],
  ['mothersDay', 'festival', 'मातातीर्थ औंसी'],
  ['fathersDay', 'festival', 'कुशे औंसी', 'बुबाको मुख'],
  ['riceDay', 'festival', 'राष्ट्रिय धान दिवस'],
  ['guruPurnima', 'festival', 'गुरु पूर्णिमा', 'व्यास जयन्ती'],
  ['nagPanchami', 'festival', 'नाग पञ्चमी'],
  ['gathemangal', 'festival', 'गथांमुग'],
  ['rishiPanchami', 'festival', 'ऋषि पञ्चमी'],
  ['haribodhini', 'festival', 'हरिबोधिनी'],
  ['vivahaPanchami', 'festival', 'विवाह पञ्चमी'],
  ['balaChaturdashi', 'festival', 'बाला चतुर्दशी'],
  ['tolLhosar', 'festival', 'तोल ल्हो'],
  ['swasthani', 'festival', 'श्री स्वस्थानी व्रत कथा प्रारम्भ', 'श्री स्वस्थानी व्रत कथा आरम्भ'],
  ['chaiteDashain', 'festival', 'चैते दशैं'],
];

// A published year must include all of these, each a holiday.
const MUST_HAVE = ['newYear', 'buddha', 'constitution', 'ghatasthapana', 'dashami',
  'laxmiPuja', 'bhaiTika', 'maghe', 'shivaratri'];

const LEVELS = ['festival', 'some', 'everyone'];

// Evens out spelling differences so names can be compared.
const plain = (text) => text.normalize('NFC')
  .replace(/ाै/g, 'ौ').replace(/ँ/g, 'ं').replace(/पुर्णि/g, 'पूर्णि').replace(/पुजा/g, 'पूजा')
  .replace(/विदा/g, 'बिदा').replace(/र्द्ध/g, 'र्ध').replace(/[\s:ः\-–]/g, '');
const PATTERNS = FESTIVALS.map(([id, who, ...names]) => ({ id, who, names: names.map(plain) }));

// Turns one day from the API into a calendar entry, or null if there's nothing to show.
function readDay(day, date) {
  const events = [day.events ?? []].flat().filter((e) => typeof e === 'string')
    .flatMap((e) => e.split(/,(?![^(]*\))/)).map((e) => e.trim()).filter(Boolean);
  const holiday = day.isHoliday === true;

  let found = [];
  for (const { id, who, names } of PATTERNS) {
    if (id === 'newYear' && date !== '01-01') continue; // 1 January is listed the same way
    const event = events.map(plain).find((e) => names.some((n) => e.startsWith(n)));
    if (!event) continue;
    if (['dashain', 'tihar', 'democracy', 'peoplesWar'].includes(id) && !holiday) continue;
    if (id === 'tihar' && found.length) continue;
    const limited = who === 'everyone' && /\(.*(मात्र|बिदा|उपत्यका|प्रदेश)/.test(event);
    found.push({ id, level: limited ? 1 : LEVELS.indexOf(who) });
  }
  found.sort((a, b) => b.level - a.level);

  // A one-off day off, such as an election: use its Nepali name. Mero Miti also
  // flags some ordinary days, so the name itself has to say it's a day off.
  if (holiday && !found.some((f) => f.level > 0)) {
    const name = events.find((e) => /बिदा|विदा|निर्वाचन|शोक|शहीद/.test(e));
    const limited = name && /\(.*(मात्र|उपत्यका|प्रदेश)/.test(name);
    if (name) found.unshift({ id: [name, name], level: limited ? 1 : 2 });
  }
  if (!found.length) return null;
  return [holiday ? LEVELS[found[0].level] : 'festival', ...found.map((f) => f.id)];
}

class NotReady extends Error {}

async function fetchMonth(year, month, key) {
  let response;
  try {
    response = await fetch(`${API}/${year}/${month}`, {
      headers: { Accept: 'application/json', 'x-api-key': key },
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error("Couldn't reach meromiti.com. Check your internet connection and try again.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error(`Mero Miti didn't accept the API key. Delete ${path.basename(KEY_FILE)} and run this again to enter a new one.`);
  }
  if (response.status === 404) throw new NotReady('Mero Miti has not published it');
  if (!response.ok) throw new Error(`Mero Miti returned an error (${response.status}). Try again later.`);
  return response.json().catch(() => { throw new Error('Mero Miti sent something that is not calendar data.'); });
}

// Downloads a year and checks it. firstDay is the AD date it has to start on.
async function readYear(year, firstDay, key, app) {
  const months = [];
  const festivals = {};
  let expected = app.keyToDayNumber(firstDay);
  for (let month = 1; month <= 12; month++) {
    const data = await fetchMonth(year, month, key);
    const days = data?.days;
    if (!Array.isArray(days) || !days.length) throw new NotReady('Mero Miti has not published it');
    if (Number(data.year) !== year || Number(data.month) !== month) throw new NotReady('the data was for a different month');
    if (data.totalDays !== undefined && Number(data.totalDays) !== days.length) throw new NotReady(`month ${month} is incomplete`);
    days.forEach((day, i) => {
      if (Number(day.day) !== i + 1 || day.englishDate !== app.dayNumberToKey(expected)) {
        throw new NotReady(`the dates in month ${month} don't follow on from each other`);
      }
      expected++;
      const date = `${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
      const entry = readDay(day, date);
      if (entry) festivals[date] = entry;
    });
    months.push(days.length);
  }
  if (!app.isBsYearValid(months)) throw new NotReady("the month lengths don't add up to a year");
  const holidays = Object.values(festivals).filter(([who]) => who === 'everyone').flat();
  const missing = MUST_HAVE.filter((id) => !holidays.includes(id));
  if (missing.length) throw new NotReady(`its festivals are not complete yet (missing: ${missing.join(', ')})`);
  return { months, festivals };
}

// Loads the calendar's own date code, with the given updates applied.
function loadApp(updates) {
  const code = ['nepali-date.js', 'holidays.js'].map((f) => fs.readFileSync(inFolder(f), 'utf8')).join('\n');
  return new Function('CALENDAR_UPDATES', `${code}
    return { adToBs, bsToAd, keyToDayNumber, dayNumberToKey, isBsYearValid, BS_LAST_CONFIRMED_YEAR };`)(updates);
}

function loadUpdates() {
  if (!fs.existsSync(UPDATES_FILE)) return {};
  return new Function(`${fs.readFileSync(UPDATES_FILE, 'utf8')}\nreturn CALENDAR_UPDATES;`)();
}

function saveUpdates(updates) {
  const text = `'use strict';

// New BS years, written by update-calendar.js. Don't edit this by hand.
// Source: Mero Miti, https://meromiti.com
const CALENDAR_UPDATES = ${JSON.stringify(updates, null, 1).replace(/\n\s{3,}/g, ' ').replace(/\n {2}\]/g, ']')};
`;
  if (JSON.stringify(new Function(`${text}\nreturn CALENDAR_UPDATES;`)()) !== JSON.stringify(updates)) {
    throw new Error("The update couldn't be written correctly, so nothing was changed.");
  }
  fs.writeFileSync(`${UPDATES_FILE}.new`, text);
  fs.renameSync(`${UPDATES_FILE}.new`, UPDATES_FILE);
}

async function getKey() {
  if (fs.existsSync(KEY_FILE)) {
    const saved = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (saved) return saved;
  }
  // The weekly Windows task passes --auto, as nobody is there to type a key.
  if (process.argv.includes('--auto') || !process.stdin.isTTY) throw new Error('No API key yet. Double-click "Update calendar.cmd" once to enter it.');
  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  const key = (await prompt.question('Paste your Mero Miti API key and press Enter: ')).trim();
  prompt.close();
  if (!key) throw new Error('No API key entered, so nothing was changed.');
  fs.writeFileSync(KEY_FILE, `${key}\n`);
  return key;
}

async function main() {
  const updates = loadUpdates();
  let app = loadApp(updates);
  const now = new Date();
  const today = app.adToBs(app.dayNumberToKey(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000));
  // This year is included because the government can change its holidays.
  const years = [];
  for (let y = Math.min(app.BS_LAST_CONFIRMED_YEAR + 1, today.year); y <= today.year + 1; y++) {
    if (y >= today.year || !updates[y]) years.push(y);
  }

  const key = await getKey();
  for (const year of years) {
    console.log(`Checking ${year} BS...`);
    let result;
    try {
      result = await readYear(year, app.bsToAd({ year, month: 0, day: 1 }), key, app);
    } catch (error) {
      if (!(error instanceof NotReady)) throw error;
      console.log(`${year} BS wasn't updated: ${error.message}. ${year <= app.BS_LAST_CONFIRMED_YEAR || updates[year] ? 'Keeping the version you have.' : 'Try again later.'}`);
      if (year <= app.BS_LAST_CONFIRMED_YEAR || updates[year]) continue;
      return; // later years depend on this one
    }
    if (JSON.stringify(updates[year]) === JSON.stringify(result)) {
      console.log(`${year} BS is already up to date.`);
      continue;
    }
    updates[year] = result;
    saveUpdates(updates);
    app = loadApp(updates);
    console.log(`Saved ${year} BS, with ${Object.keys(result.festivals).length} festival days. Reload the calendar to see it.`);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { readDay };
