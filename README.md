<p align="center"><img src="docs/banner.webp" alt="Piecework Tracker: what it does, its tech and a screenshot" width="100%"></p>

# Piecework Tracker

![Claude API](https://img.shields.io/badge/Claude_API-D97757?logo=anthropic&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white) ![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black) ![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white) ![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

A mobile app for people who assemble products at home on a piece-rate basis. It tracks the parts kit, tells you which part will run out first, how many pieces a day you need for your monthly goal or pay target, and packs finished pieces into boxes. Two AI features save typing: **photograph a delivery slip to add stock**, and **ask the tracker questions in plain English**.

I built the first version for my own piece-rate work, because I kept running out of one small part in the middle of a week and had no quick way to see how many pieces a day I needed. I use it daily on my Android phone. This public version uses a made-up product with invented part codes.

<!-- Screenshots / demo GIF: Settings → "Load demo data", then Home, Stock and Ask. -->

<p><img src="docs/home.png" alt="Home screen" width="280"> <img src="docs/stock.png" alt="Stock screen" width="280"></p>

## Features

| Tab | What it does |
| --- | --- |
| Home | Pieces this month vs goal, estimated earnings, pieces needed per remaining working day, how many pieces the current stock still allows and which part limits it, last 7 days chart |
| Stock | Stock per part, working days each part lasts at your recent pace, add stock by hand or **from a photo** |
| Boxes | Pack full boxes from unboxed pieces |
| Target | Pieces, pieces per day, boxes and components needed to earn a pay target |
| Ask | **Plain-English questions** such as "Which part runs out first at my pace?" |
| Settings | Rate, goals, box size, your own product and parts kit, backup, demo data |

It installs to the Android home screen as a web app (PWA), works offline, and keeps data on the phone.

## How the AI works

```mermaid
flowchart LR
    A[Phone app] -- photo, resized to 1600px --> S["/api/scan"]
    S -- image + known part codes --> C1[Claude vision<br/>structured output]
    C1 -- "items: code, quantity, confidence" --> A
    A -- matched to your parts, you confirm --> St[(Stock on the phone)]
    A -- question + tracker data --> K["/api/ask"]
    K <-- tool calls --> T[App's own calculations<br/>stock, forecast, goal, pay]
    K <--> C2[Claude]
    K -- short answer --> A
```

- **Photo to stock** (`api/scan.js`): Claude reads part codes and quantities from the photo and returns them in a fixed JSON shape (structured outputs). The app matches codes to your parts, fills the form, and nothing is saved until you confirm.
- **Ask your tracker** (`api/ask.js`): Claude answers by calling four tools (`src/tools.js`) that run the same functions the app uses (`src/logic.js`). Every number in an answer comes from the code, not from the model guessing.
- The API key lives only on the server. A daily request limit and an optional app token keep a public demo from running up a bill.

## Built with

- **React 19, JavaScript**: app
- **Vite 7**: build
- **Claude API (vision, tool use, structured outputs)**: AI
- **Vercel serverless functions**: API
- **Zod**: validation
- **PWA**: installs on Android
- **Vitest**: tests

## Run it

```bash
npm install
npm run dev        # app on http://localhost:5173 (AI buttons need the server below)
npm test           # 19 tests: calculations, tools, the ask loop and the scan request
```

### Deploy with the AI features (Vercel, free tier)

1. Import this repository in Vercel. The `api/` folder becomes the two serverless functions.
2. In the Vercel project settings, add `ANTHROPIC_API_KEY` (see `.env.example` for the optional settings).
3. Set a monthly spend limit for the key in the Claude Console.
4. Open the site on your phone and choose "Add to Home screen".

Get a key: `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`. The default model is `claude-opus-5-6` (override with `TRACKER_MODEL`).

## Code layout

```
src/logic.js      pure calculations: bottleneck, working days, pay plan, forecast, state changes
src/tools.js      tool definitions Claude can call, backed by logic.js
src/storage.js    saves on the device (localStorage, or the host app's storage if it has one)
src/ai.js         photo resizing and calls to the two endpoints
src/App.jsx       the screens
api/scan.js       photo → parts and quantities
api/ask.js        question → answer, with a tool-calling loop
public/           manifest, icon and offline service worker
tests/            Vitest tests
```

## What I learned

- Keeping the maths in plain functions made it easy to test and easy to give to the AI as tools.
- An AI feature is only useful if a person checks its output where mistakes cost something, so the photo result always waits for confirmation.
- Found and fixed an off-by-one in the working-days count while writing tests.

## Contributing

This is a portfolio project, but issues and suggestions are welcome. To propose a change, open an issue first, then a pull request from a branch with a short description and passing tests.

## License

[MIT](LICENSE).
