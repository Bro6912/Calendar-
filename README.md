# Nepali Calendar

A calendar for both AD and Nepali Bikram Sambat (BS) dates. It's plain HTML, CSS
and JavaScript with nothing to install or build.

![Kartik 2083 in the BS calendar, with Dashain and Tihar holidays](screenshots/bs.jpg)

![October 2026 in the AD calendar](screenshots/ad.jpg)

## Features

- Switch between AD and BS, with BS in English or Nepali
- Convert dates between AD and BS
- Nepali festivals and public holidays for 2077 to 2083 BS
- Add, edit and delete events, and drag them to another day
- Event reminders while the page is open
- Light and dark themes
- Works offline, and events are saved in your browser

## Run it

Download the project and open `index.html` in a browser.

## Put it online

Any static host works, such as Vercel, Netlify or GitHub Pages. There is no build
step: leave the build command empty and serve the main folder.

## Add a new BS year

BS month lengths change every year and are published shortly before the year
starts. Years after 2083 are estimates until they're updated. There are two ways:

- **In the calendar:** open **Convert date**, then **Correct a BS year**. This
  saves only in your own browser.
- **With the updater:** install [Node.js](https://nodejs.org), then run
  `node update-calendar.js`, or double-click `Update calendar.cmd` on Windows. It
  gets the year from [Mero Miti](https://meromiti.com/api-docs) and saves it in
  `calendar-updates.js`.

The updater asks for your own Mero Miti API key and keeps it in
`meromiti-key.txt`. Git ignores that file. Don't share it.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css`, `script.js` | The calendar |
| `nepali-date.js` | BS month lengths and date conversion |
| `holidays.js` | Festivals and public holidays |
| `calendar-updates.js` | New years saved by the updater |
| `update-calendar.js` | The updater |

## License

The code is under the [MIT License](LICENSE). The font and holiday data keep their
own licenses, listed below.

## Credits

- BS dates after 2090 and most holiday dates:
  [NepDate](https://github.com/RajuPrasai/NepDate), MIT License
  (`holidays-LICENSE.txt`)
- Nepali font: Mukta, SIL Open Font License (`fonts/Mukta-LICENSE.txt`)

Holiday dates are unofficial. Check important ones against the government's list.
