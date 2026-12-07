<p align="center"><img src="web/icons/icon-192.png" width="96" alt="Vin Bot"></p>

<h1 align="center">Vin Bot</h1>

<p align="center"><b>WhatsApp business bot</b> with AI auto-replies, AI-agent control (MCP), auto status view &amp; like, anti-delete, anti-view-once, and a mobile app to run it all.</p>

<p align="center">
  <a href="https://vin-bot.vercel.app"><img src="https://img.shields.io/badge/Open_the_app-0a0a0a?style=for-the-badge" alt="Open the Vin Bot app"></a>
  <a href="https://vin-bot.vercel.app/#/pair"><img src="https://img.shields.io/badge/Pair_WhatsApp_(free)-0a0a0a?style=for-the-badge" alt="Pair WhatsApp"></a>
  <a href="https://vin-bot.vercel.app/#/deploy"><img src="https://img.shields.io/badge/Deploy_builder-0a0a0a?style=for-the-badge" alt="Deploy builder"></a>
</p>

---

## Step 1: Pair WhatsApp (free)

Open **[vin-bot.vercel.app/#/pair](https://vin-bot.vercel.app/#/pair)**, enter your number, and type the code it shows in WhatsApp (*Settings → Linked devices → Link a device → Link with phone number instead*). You get a **`SESSION_ID`**. It is shown on the page and also sent to your own WhatsApp chat. Nothing is stored on the site.

Keep the `SESSION_ID` secret: anyone who has it can use your WhatsApp. To cut it off, remove the device in *Linked devices*.

## Step 2: Deploy

Each button opens the host with the repo selected and a form for the environment variables, so you can edit every value before deploying. Fill in **`SESSION_ID`** (from step 1), **`OWNER_NUMBER`** (your WhatsApp number) and **`API_TOKEN`** (a password you choose; Heroku and Render generate one).

> Prefer filling the form once? The **[Deploy builder](https://vin-bot.vercel.app/#/deploy)** in the app takes your settings and opens Heroku or Koyeb with every value already filled in. It also gives you ready-made variables for Railway, Render and Hugging Face, and commands for a VPS or Docker.

| Host | Button | Cost | Notes |
|---|---|---|---|
| **Heroku** | [![Deploy to Heroku](https://www.herokucdn.com/deploy/button.svg)](https://www.heroku.com/deploy?template=https://github.com/adobe4/Knightbot-MD) | from $5/mo | Most reliable one-click. Uses `app.json`, so every variable is listed with a description. |
| **Render** | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/adobe4/Knightbot-MD) | **free** | Uses `render.yaml` and asks for each value. Free services sleep after 15 min with no traffic (see *Keep it awake*). |
| **Koyeb** | [![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=git&builder=dockerfile&repository=github.com/adobe4/Knightbot-MD&branch=main&name=vin-bot&ports=3000;http;/&env[SESSION_ID]=&env[OWNER_NUMBER]=&env[API_TOKEN]=&env[BOT_NAME]=Vin%20Bot&env[AI_PROVIDER]=anthropic&env[AI_API_KEY]=) | **free** | Docker build, variables editable on the deploy screen. The free instance sleeps after 1 h with no traffic. |
| **Railway** | [![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new) | trial credit, then ~$5/mo | Always on. *Deploy from GitHub repo* → pick this repo → *Variables → Raw Editor* and paste the variables from the Deploy builder. |
| **Hugging Face Spaces** | [![Open in Spaces](https://img.shields.io/badge/Deploy_to_Spaces-0a0a0a?style=flat-square)](https://huggingface.co/new-space?sdk=docker) | **free** | Docker Space. Import this repo, add the variables as *Secrets*, plus `PORT=7860`. |
| **Oracle Cloud** | [Always Free VM](https://www.oracle.com/cloud/free/) | **free forever** | ARM VM that never sleeps: the best free option. Use the VPS commands below. |
| **Google Cloud** | [e2-micro free tier](https://cloud.google.com/free) | **free forever** | Small VM that never sleeps. Use the VPS commands below. |
| **Any VPS / PC** | [VPS commands](#vps-or-your-pc-docker) | from ~$4/mo | DigitalOcean, Hetzner, Contabo, a Raspberry Pi, your laptop… |

> The buttons deploy the **`main`** branch. If you are reading this on another branch, merge it into `main` first (or set the branch in the Deploy builder).

## Step 3: Manage it

1. Copy your app's `https://` link from the host.
2. Open the **[Vin Bot app](https://vin-bot.vercel.app)** → *Open my bot* → paste the link and your `API_TOKEN`.
3. Set up the bot and your business replies.
4. On hosts that wipe the disk (Heroku, Render, Koyeb, Hugging Face): open *More → Backup* and save **`BOT_CONFIG`** as a variable, so the bot keeps its settings after a restart.

Skipped step 1? The bot can also pair after deploying: open *Connect* in the app and use a QR code or pairing code.

**Keep it awake (free hosts):** a bot only answers while it runs. On Render, Koyeb and Hugging Face, add a free uptime monitor (for example UptimeRobot or cron-job.org) that opens `https://<your-app>/health` every 5 minutes. Oracle Cloud, Google Cloud, Railway and paid Heroku dynos don't sleep.

## The Vin Bot app

**[vin-bot.vercel.app](https://vin-bot.vercel.app)** is an installable mobile app (PWA). Open it on your phone and choose *Add to Home Screen*: it opens full screen like a normal app.

- **Several bots:** save as many as you like (URL + API token, stored only on your device) and switch from the top bar
- **Home:** connection, counters and quick switches (auto-reply, status view/like, anti-delete, anti-view-once, always online)
- **Chats:** read and reply, get an AI draft, pause the bot in a chat, choose a business per chat
- **Inbox:** the agent-mode queue
- **Settings, AI, Businesses:** every option, the AI key and model, voice notes, instructions, FAQs, opening hours
- **Link WhatsApp:** QR code or pairing code
- **Connect an AI agent:** MCP address and ready-to-copy setup for Claude Code, Claude Desktop, Cursor
- **Backup:** `SESSION_ID` and `BOT_CONFIG`
- **Deploy:** the deploy builder

Every bot also serves the same app itself, at `https://<your-bot>/` (and `/dashboard`). Send **`.app`** to the bot and it sends you a one-tap login link in your own chat.

The Vercel app talks to your bot straight from your browser, so the bot needs an **`https://`** address (every host above gives you one; on a VPS use the Cloudflare Tunnel or Caddy line below). To host the app yourself, deploy the `web/` folder to any static host (on Vercel: *Root Directory* = `web`).

## Your own phone or PC (free)

The bot can run on any device that stays on and online. You don't need a host. Run it in only **one** place at a time: two copies with the same session kick each other off WhatsApp.

**Android phone (Termux)**

1. Install **Termux** from [F-Droid](https://f-droid.org/packages/com.termux/). The Play Store version is outdated.
2. Open Termux and run:
   ```
   curl -fsSL https://raw.githubusercontent.com/adobe4/Knightbot-MD/main/scripts/termux.sh | bash
   ```
3. Enter your number, then paste your `SESSION_ID` from [the pair page](https://vin-bot.vercel.app/#/pair).
4. Open the dashboard link it prints in the phone's browser. The bot also sends it to your WhatsApp chat with yourself.

To keep it running: in Android settings, turn off battery optimization for Termux and keep it charging. To update later, run the same command again.

**Windows, Mac or Linux PC**

1. Install [Node.js LTS](https://nodejs.org) and [Git](https://git-scm.com).
2. In a terminal (PowerShell on Windows):
   ```
   git clone https://github.com/adobe4/Knightbot-MD vin-bot
   cd vin-bot
   npm install --omit=dev --legacy-peer-deps
   ```
3. Create a file named `.env` in that folder:
   ```
   SESSION_ID=VINBOT~...your session...
   OWNER_NUMBER=255712345678
   API_TOKEN=any-long-password
   ```
4. Run `npm start` and open http://localhost:3000. From a phone on the same Wi-Fi, open `http://<your-PC-IP>:3000`.

Turn off sleep in the PC's power settings, otherwise the bot stops when the screen locks.

## VPS or your PC (Docker)

```bash
curl -fsSL https://get.docker.com | sh          # install Docker (skip if you have it)
git clone https://github.com/adobe4/Knightbot-MD vin-bot && cd vin-bot
cp .env.example .env && nano .env                # OWNER_NUMBER, API_TOKEN, AI_API_KEY…
docker build -t vin-bot .
docker run -d --name vin-bot --restart unless-stopped --env-file .env -p 3000:3000 \
  -v vin-bot-data:/app/data -v vin-bot-session:/app/session vin-bot

# free https address for the app (prints https://…trycloudflare.com)
docker run -d --name vin-bot-tunnel --restart unless-stopped --network host cloudflare/cloudflared tunnel --url http://localhost:3000
docker logs vin-bot-tunnel 2>&1 | grep -o 'https://[^ ]*trycloudflare.com'
```

The quick tunnel address changes when the tunnel restarts. For a fixed one, use a named Cloudflare Tunnel or put Caddy in front with your own domain: `caddy reverse-proxy --from bot.example.com --to :3000`.

## Features

- **Link with a QR code or a pairing code**, from the app, the bot's `/pair` page, the logs or an AI agent
- **Mobile app** to manage and deploy your bots
- **Understands voice notes** (transcription) and **images** sent by customers
- **Automatic customer replies** by the built-in AI (your API key), by **any external AI agent** over **MCP** / REST / webhook, or by keyword rules
- **Several businesses**, each with its own AI instructions, FAQs and opening hours; a chat can use a specific business
- **MCP server** built in: Claude, ChatGPT, Cursor, n8n or your own agent can manage the bot and answer customers
- **Auto status view** and **auto status like**, with a configurable or random emoji
- **Anti-delete** and **anti-view-once**, sent to you or back into the chat
- **Change the prefix**, ⏸**human takeover** (the bot pauses in a chat when you reply yourself), business hours / away message, always online, anticall, PM blocker, plus 100+ group and fun commands from [Knightbot-MD](https://github.com/mruniquehacker/Knightbot-MD)

Built on [Baileys](https://github.com/WhiskeySockets/Baileys) and Knightbot-MD.

---

## 1. Quick start without Docker

```bash
git clone https://github.com/adobe4/Knightbot-MD vin-bot && cd vin-bot
cp .env.example .env        # edit OWNER_NUMBER, API_TOKEN, AI_API_KEY, BUSINESS_INSTRUCTIONS...
npm install --legacy-peer-deps
npm start
```

Linking WhatsApp (first start only): open **`http://<server>:3000/pair?token=<API_TOKEN>`**. It shows both options side by side, and you can use either one:

- **Option 1, QR code:** *WhatsApp → Settings → Linked devices → Link a device*, then scan. The QR is also printed in the logs.
- **Option 2, pairing code:** type the bot's number on the page and press *Get pairing code*. Then on the phone: *Linked devices → Link a device → Link with phone number instead*, and enter the code. You can also set `PAIRING_NUMBER=2547XXXXXXXX` to get a code in the logs at start, type the number at the terminal prompt, or have an AI agent call the MCP tool `request_pairing_code`.

Then open **`http://<server>:3000/`** (the Vin Bot app) and log in with your API token.

Keep it running with pm2:

```bash
npm i -g pm2 && pm2 start ecosystem.config.js && pm2 save && pm2 startup
```

Requires Node.js 20+ and `ffmpeg` (used by sticker and media commands).

## 2. Deploy (details)

### Railway
1. New project → *Deploy from GitHub repo* (uses the included `Dockerfile` and `railway.json`).
2. Add a **Volume** mounted at `/data`, and set the variables `DATA_DIR=/data` and `SESSION_DIR=/data/session`, so the login and settings survive redeploys.
3. Set `API_TOKEN`, `OWNER_NUMBER`, `AI_API_KEY`, `PAIRING_NUMBER` (or use the QR).
4. *Settings → Networking → Generate domain*, then open `https://<domain>/pair?token=<API_TOKEN>` to link.

### Heroku
1. Use the **Deploy to Heroku** button above (`app.json` adds the Node.js and ffmpeg buildpacks), or push with git.
2. Use a **Basic** (or higher) dyno: eco dynos sleep, and a sleeping bot can't reply.
3. Heroku wipes the disk on every restart. After linking and setting things up, send **`.getsession`** and **`.exportconfig`** to the bot (or use the app's *Backup* screen), and paste the results as the `SESSION_ID` and `BOT_CONFIG` config vars. The bot then stays linked and keeps its settings. Export again after you change settings.

### Docker
```bash
docker build -t vin-bot .
docker run -d --name bot -p 3000:3000 --env-file .env \
  -e DATA_DIR=/data -e SESSION_DIR=/data/session -v bot-data:/data vin-bot
```

## 3. Set up the AI and your business

All settings can be changed in three ways: WhatsApp commands (owner only), MCP tools, or the REST API. They are saved to `data/botconfig.json` and override the env vars.

From your own WhatsApp (chat with yourself, or any chat as owner):

```
.setai provider anthropic          (or openai, gemini, groq, openrouter, deepseek, ollama, custom)
.setai key sk-...                  (the bot tries to delete your message afterwards)
.setai model claude-opus-5-5       (optional; empty = provider default)
.biz set instructions You are the assistant for Mama Pizza in Nairobi. Large pizza KES 1200, delivery KES 200 within 5 km, open 10am-10pm...
.biz faq add menu,price list | Margherita, Pepperoni, BBQ Chicken. Large KES 1200.
.setai test Do you deliver to Westlands?
.autoreply on
```

Several businesses (for example, if you run bots for several clients, or one number for two brands):

```
.biz add Glow Salon        → creates id "glow-salon"
.biz use glow-salon        → makes it the default
.biz assign glow-salon     → (in a chat) only this chat uses Glow Salon
.biz hours on
.biz hours sun closed
.biz timezone Africa/Nairobi
.biz set away We're closed, we'll reply at 8am!
```

### Auto-reply modes

| Mode | Who replies |
|---|---|
| `ai` | The built-in AI, using your API key and the business instructions. Default. |
| `agent` | Messages are queued. An external AI agent reads them with MCP (`get_pending_messages`) or REST and answers with `reply`. Optionally the webhook is called for each message, an instant acknowledgement is sent (`.autoreply ack Thanks, one moment!`), and the built-in AI takes over if no agent answered within N seconds (`agentFallbackSeconds`). |
| `keywords` | Only FAQ rules and the away message, no AI. |

FAQ rules and business hours apply in every mode. The bot waits a moment (`.autoreply delay 2`) so that three quick messages get one reply. In groups it replies only when mentioned or replied to, and only if `.autoreply groups on`. When you type in a chat yourself from your phone, the bot stays quiet there for `.autoreply takeover 30` minutes (`.pausebot` / `.resumebot` to control it manually).

### Voice notes and images

With `.autoreply media on` (the default), voice notes are transcribed and images are shown to the AI, so it can answer *"how much is this one?"* with a photo, or a spoken question.

- **Images** work with vision models: Claude, GPT-4o/4.1, Gemini. If your model can't read images, the bot answers from the text alone.
- **Voice notes** need a transcription provider. OpenAI, Groq and Gemini can do it with your main key. **Anthropic can't transcribe audio**, so if you use Claude, add a Groq key (free tier): `.setai voice groq gsk_...`, or set `GROQ_API_KEY`.
- In agent mode, `get_pending_messages` lists `mediaMessageIds`, and agents can look at them with the MCP tool `get_message_media`.

## 4. App and web dashboard

See **[The Vin Bot app](#the-vin-bot-app)** above: use [vin-bot.vercel.app](https://vin-bot.vercel.app), or `https://<your-bot>/` on the bot itself, and log in with your API token. Send `.app` to the bot for a one-tap login link.

Chat history and AI memory are saved in `data/` and survive restarts.

## 5. Manage it with AI agents (MCP)

The bot serves an MCP endpoint (Streamable HTTP) at **`https://<your-domain>/mcp`**, protected by `Authorization: Bearer <API_TOKEN>`. Send `.apitoken` on WhatsApp to get the token sent to your own chat.

**Claude Code**
```bash
claude mcp add --transport http whatsapp https://<your-domain>/mcp --header "Authorization: Bearer <API_TOKEN>"
```

**Claude Desktop / Cursor / any client that uses a JSON config** (via the `mcp-remote` bridge):
```json
{
  "mcpServers": {
    "whatsapp": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://<your-domain>/mcp", "--header", "Authorization: Bearer <API_TOKEN>"]
    }
  }
}
```
Clients that support remote MCP servers directly (Claude.ai custom connectors, ChatGPT, n8n MCP Client, etc.) can use the URL with the header. If a client can't send headers, use `https://<your-domain>/mcp?token=<API_TOKEN>`.

Then just ask, for example: *"Turn on auto-reply in agent mode, change the status emoji to 🔥, and answer all pending customer messages using the Mama Pizza instructions."*

| MCP tool | What it does |
|---|---|
| `bot_status`, `get_settings` | Connection, counters, full config (keys masked) |
| `update_settings` | Prefix, status view/like/emoji, anti-delete, anti-view-once, auto-reply mode/groups/delay/takeover, webhook, always online… |
| `set_ai_provider` | Provider, API key, model, base URL |
| `list_businesses`, `get_business`, `upsert_business`, `delete_business`, `set_active_business`, `assign_business_to_chat` | Business profiles, instructions, FAQs, hours |
| `get_link_status`, `request_pairing_code` | Link WhatsApp without a QR |
| `list_chats`, `get_messages`, `get_pending_messages`, `get_message_media` | Read conversations, the queue, and customer images / voice notes |
| `reply`, `send_message`, `send_media`, `react`, `mark_handled` | Talk to customers |
| `pause_chat`, `resume_chat` | Human takeover per chat |
| `draft_ai_reply`, `clear_ai_memory` | Preview what the built-in AI would answer; reset memory |

## 6. REST API and webhook

Same token: `Authorization: Bearer <API_TOKEN>`.

```
GET    /api/status                    GET    /api/settings          PATCH /api/settings {"prefix":"!"}
PUT    /api/ai {"provider":"openai","apiKey":"sk-..."}
GET    /api/businesses                POST   /api/businesses {...}   PUT /api/businesses/:id   DELETE /api/businesses/:id
POST   /api/businesses/:id/activate
GET    /api/chats                     GET    /api/chats/:chat/messages
POST   /api/chats/:chat/reply {"text":"..."}     POST /api/chats/:chat/pause {"minutes":30}   POST /api/chats/:chat/resume
GET    /api/pending                   DELETE /api/pending/:idOrChat
POST   /api/send {"to":"254712345678","text":"Hi"}   (or {"to","url","type":"image","caption"})
POST   /api/react {"chat","messageId","emoji"}       POST /api/draft {"chat","text"}
GET    /api/pair                      POST   /api/pair {"number":"254712345678"}   (QR image + pairing code)
GET    /api/media/:messageId          GET    /api/export/session    GET /api/export/config    DELETE /api/memory
GET    /health, /pair, /dashboard  (pages; data needs the token)
```

In agent mode, if `WEBHOOK_URL` is set, every queued customer message is POSTed as `{"event":"message","message":{id, chatId, sender, senderName, text, business...},"business":{...}}`, with an `X-Signature-256: sha256=<hmac>` header when `WEBHOOK_SECRET` is set. Answer with `POST /api/chats/:chat/reply`. This works with n8n, Make, Zapier or your own code.

## 7. WhatsApp commands

Type `.menu` for everything, or `.bizmenu` for the business commands. With a custom prefix, use it instead of `.`.

| Command | |
|---|---|
| `.setprefix !` | Change the command prefix |
| `.autostatus on/off` | Auto view statuses |
| `.autostatusreact on/off` | Auto like statuses |
| `.setemoji 🔥` / `.setemoji random on` / `.setemoji list 😍,🔥,💯` | Status like emoji |
| `.antidelete on/off [chat\|owner]` | Recover deleted messages |
| `.antiviewonce on/off [chat\|owner]` | Save view-once photos, videos and voice notes |
| `.save` (reply to a status) | Save a status to your chat |
| `.autoreply on/off/mode/groups/takeover/delay/ack` | Auto-reply settings |
| `.setai provider/key/model/baseurl/test` | AI settings |
| `.setai voice groq <key>` / `.setai vision on/off` / `.autoreply media on/off` | Voice notes and images |
| `.getsession`, `.exportconfig` | Backups for Heroku (sent to your own chat) |
| `.app` (or `.dashboard`) | Sends you a one-tap login link to the Vin Bot app |
| `.biz list/show/add/use/set/faq/hours/timezone/assign/delete` | Businesses and instructions |
| `.pausebot [min]` / `.resumebot` | Stop or resume the bot in the current chat |
| `.alwaysonline on/off`, `.anticall`, `.pmblocker`, `.mode public/private` | Other owner settings |
| `.botconfig`, `.apitoken` | Show status / send yourself the API token |

Owner commands work from the bot's own number, from `OWNER_NUMBER`, and for sudo users (`.sudo add`).

## 8. Tests

```bash
npm test
```
This runs an end-to-end test with a fake WhatsApp connection (REST, MCP, auto-reply modes, human takeover, business commands, linking, pages, persistence), and AI tests against a local mock server (all providers, images, voice transcription). It makes no real WhatsApp or AI calls.

---

## Credits

- [Professor](https://github.com/mruniquehacker) — original Knightbot-MD
- [Baileys](https://github.com/WhiskeySockets/Baileys)
- [TechGod143](https://github.com/TechGod143) and [Dgxeon](https://github.com/Dgxeon) for the pair code

## Important warning

This is **not** an official WhatsApp product. It uses the unofficial WhatsApp Web protocol, which WhatsApp may treat as automation, so **your number can be banned**, especially for bulk or unsolicited messages. Use a number you can afford to lose, reply only to people who message you, and don't spam. For guaranteed compliance at scale, use the official WhatsApp Business Platform (Cloud API). The developers are not responsible for bans or misuse.

## Legal

- Not affiliated with, authorized, maintained, sponsored or endorsed by WhatsApp or its affiliates.
- Do not use this bot to send bulk messages, spam, or for illegal purposes.

### License
MIT License. You must use this software lawfully, keep the original license and copyright notices, and credit the original authors.

Copyright (c) 2024 Professor. Business edition additions are released under the same license.
