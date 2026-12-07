# 🤖 Knight Bot — Business Edition

A WhatsApp bot for businesses, built on [Baileys](https://github.com/WhiskeySockets/Baileys) and [Knightbot-MD](https://github.com/mruniquehacker/Knightbot-MD):

- 💬 **Automatic customer replies** by the built-in AI (your API key), by **any external AI agent** over **MCP** / REST / webhook, or by keyword rules
- 🏢 **Several businesses**, each with its own AI instructions, FAQs and opening hours; a chat can use a specific business
- 🧩 **MCP server** built in: Claude, ChatGPT, Cursor, n8n or your own agent can manage the bot and answer customers
- 👀 **Auto status view** and **auto status like**, with a configurable or random emoji
- 🗑️ **Anti-delete** and 👁️ **anti-view-once**, sent to you or back into the chat
- 🔣 **Change the prefix**, ⏸️ **human takeover** (the bot pauses in a chat when you reply yourself), business hours / away message, always online, anticall, PM blocker, plus 100+ group and fun commands from Knightbot
- ☁️ Runs on a **VPS, Heroku, Railway or Docker**

---

## 1. Quick start (VPS / your PC)

```bash
git clone <your-repo-url> bot && cd bot
cp .env.example .env        # edit OWNER_NUMBER, API_TOKEN, AI_API_KEY, BUSINESS_INSTRUCTIONS...
npm install --legacy-peer-deps
npm start
```

Linking WhatsApp (first start only):

- **Pairing code:** set `PAIRING_NUMBER=2547XXXXXXXX` (the bot's number). The code is printed in the logs and shown at `http://<server>:3000/pair?token=<API_TOKEN>`. On the phone: *WhatsApp → Settings → Linked devices → Link a device → Link with phone number instead*.
- **QR code:** leave `PAIRING_NUMBER` empty and scan the QR in the logs or at `/pair?token=<API_TOKEN>`.

Keep it running with pm2:

```bash
npm i -g pm2 && pm2 start ecosystem.config.js && pm2 save && pm2 startup
```

Requires Node.js 20+ and `ffmpeg` (used by sticker and media commands).

## 2. Deploy

### Railway
1. New project → *Deploy from GitHub repo* (uses the included `Dockerfile` and `railway.json`).
2. Add a **Volume** mounted at `/data`, and set the variables `DATA_DIR=/data` and `SESSION_DIR=/data/session`, so the login and settings survive redeploys.
3. Set `API_TOKEN`, `OWNER_NUMBER`, `AI_API_KEY`, `PAIRING_NUMBER` (or use the QR).
4. *Settings → Networking → Generate domain*, then open `https://<domain>/pair?token=<API_TOKEN>` to link.

### Heroku
1. Create the app from this repo (`app.json` adds the Node.js and ffmpeg buildpacks), or push with git.
2. Use a **Basic** (or higher) dyno: eco dynos sleep, and a sleeping bot can't reply.
3. Heroku wipes the disk on every restart. After linking once, put your session in `SESSION_ID` (base64 of `session/creds.json`: `base64 -w0 session/creds.json`), and set your settings as config vars (`.env.example` lists them all), because changes made from chat or MCP are lost on restart.

### Docker
```bash
docker build -t whatsapp-business-bot .
docker run -d --name bot -p 3000:3000 --env-file .env \
  -e DATA_DIR=/data -e SESSION_DIR=/data/session -v bot-data:/data whatsapp-business-bot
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

## 4. Manage it with AI agents (MCP)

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
| `list_chats`, `get_messages`, `get_pending_messages` | Read conversations and the queue of messages waiting for a reply |
| `reply`, `send_message`, `send_media`, `react`, `mark_handled` | Talk to customers |
| `pause_chat`, `resume_chat` | Human takeover per chat |
| `draft_ai_reply`, `clear_ai_memory` | Preview what the built-in AI would answer; reset memory |

## 5. REST API and webhook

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
GET    /health  (no auth)
```

In agent mode, if `WEBHOOK_URL` is set, every queued customer message is POSTed as `{"event":"message","message":{id, chatId, sender, senderName, text, business...},"business":{...}}`, with an `X-Signature-256: sha256=<hmac>` header when `WEBHOOK_SECRET` is set. Answer with `POST /api/chats/:chat/reply`. This works with n8n, Make, Zapier or your own code.

## 6. WhatsApp commands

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
| `.biz list/show/add/use/set/faq/hours/timezone/assign/delete` | Businesses and instructions |
| `.pausebot [min]` / `.resumebot` | Stop or resume the bot in the current chat |
| `.alwaysonline on/off`, `.anticall`, `.pmblocker`, `.mode public/private` | Other owner settings |
| `.botconfig`, `.apitoken` | Show status / send yourself the API token |

Owner commands work from the bot's own number, from `OWNER_NUMBER`, and for sudo users (`.sudo add`).

## 7. Tests

```bash
npm test
```
This runs an end-to-end test with a fake WhatsApp connection (REST, MCP, auto-reply modes, human takeover, business commands). It makes no real WhatsApp or AI calls.

---

## Credits

- [Professor](https://github.com/mruniquehacker) — original Knightbot-MD
- [Baileys](https://github.com/WhiskeySockets/Baileys)
- [TechGod143](https://github.com/TechGod143) and [Dgxeon](https://github.com/Dgxeon) for the pair code

## ⚠️ Important warning

This is **not** an official WhatsApp product. It uses the unofficial WhatsApp Web protocol, which WhatsApp may treat as automation, so **your number can be banned**, especially for bulk or unsolicited messages. Use a number you can afford to lose, reply only to people who message you, and don't spam. For guaranteed compliance at scale, use the official WhatsApp Business Platform (Cloud API). The developers are not responsible for bans or misuse.

## 📝 Legal

- Not affiliated with, authorized, maintained, sponsored or endorsed by WhatsApp or its affiliates.
- Do not use this bot to send bulk messages, spam, or for illegal purposes.

### License
MIT License. You must use this software lawfully, keep the original license and copyright notices, and credit the original authors.

Copyright (c) 2024 Professor. Business edition additions are released under the same license.
