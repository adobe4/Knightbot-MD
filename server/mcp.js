/**
 * MCP server: lets any MCP-capable AI agent (Claude, ChatGPT, Cursor, n8n, custom agents...) manage the bot
 * and answer customers. Served over Streamable HTTP at /mcp (see server/http.js).
 */
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');
const { actions } = require('./actions');
const settings = require('../settings');

const ok = data => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] });
const fail = e => ({ isError: true, content: [{ type: 'text', text: `Error: ${e.message || e}` }] });
const wrap = fn => async (args) => { try { return ok(await fn(args || {})); } catch (e) { return fail(e); } };

const chat = z.string().describe('Chat: phone number in international format (e.g. 254712345678) or a WhatsApp JID (…@s.whatsapp.net / …@g.us)');

const faqSchema = z.object({
    keywords: z.array(z.string()).describe('Words/phrases that trigger this answer'),
    reply: z.string().describe('The exact reply to send'),
    match: z.enum(['contains', 'exact']).optional().describe('contains (default) or exact whole-message match')
});

const hoursSchema = z.object({
    enabled: z.boolean().optional(),
    timezone: z.string().optional().describe('IANA timezone, e.g. Africa/Nairobi'),
    schedule: z.record(z.string()).optional().describe('{ mon: "09:00-17:00", ..., sun: "" } — empty string = closed'),
    awayMessage: z.string().optional()
});

function buildMcpServer() {
    const server = new McpServer(
        { name: 'whatsapp-business-bot', version: settings.version || '1.0.0' },
        {
            instructions:
                'Tools to manage a WhatsApp business bot and talk to its customers. ' +
                'To act as the customer-support agent: call get_pending_messages, read context with get_messages, ' +
                'answer with reply (this also marks the chat handled), or mark_handled to skip. ' +
                'Use get_business to read the instructions of the business you represent before answering. ' +
                'Settings changes persist across restarts.'
        }
    );

    const tool = (name, description, inputSchema, fn, annotations = {}) =>
        server.registerTool(name, { description, inputSchema, annotations }, wrap(fn));

    // ---- status & settings ------------------------------------------------------------------
    tool('bot_status', 'Connection status, uptime, counters, active business and AI provider.', {}, () => actions.status(), { readOnlyHint: true });

    tool('get_settings', 'Full bot configuration (API keys are masked).', {}, () => actions.getSettings(), { readOnlyHint: true });

    tool('update_settings', 'Change bot features. Only pass the fields you want to change.', {
        prefix: z.string().optional().describe('Command prefix, 1-3 chars, e.g. "." "!" "#"'),
        botName: z.string().optional(),
        ownerNumber: z.string().optional().describe('Owner phone number, international format, digits only'),
        mode: z.enum(['public', 'private']).optional().describe('private = only the owner can use commands'),
        timezone: z.string().optional(),
        statusAutoView: z.boolean().optional().describe('Automatically view contacts\' statuses'),
        statusAutoReact: z.boolean().optional().describe('Automatically like (react to) statuses'),
        statusEmoji: z.string().optional().describe('Emoji used to like statuses'),
        statusRandomEmoji: z.boolean().optional().describe('Pick a random emoji from statusEmojiList'),
        statusEmojiList: z.array(z.string()).optional(),
        statusIgnore: z.array(z.string()).optional().describe('Numbers whose statuses are never viewed/liked'),
        antiDelete: z.boolean().optional().describe('Recover deleted messages'),
        antiDeleteSendTo: z.enum(['owner', 'chat']).optional(),
        antiViewOnce: z.boolean().optional().describe('Save view-once photos/videos'),
        antiViewOnceSendTo: z.enum(['owner', 'chat']).optional(),
        alwaysOnline: z.boolean().optional(),
        alwaysTyping: z.boolean().optional().describe('Show "typing…" to people who message you'),
        alwaysRecording: z.boolean().optional().describe('Show "recording audio…" to people who message you'),
        autoRead: z.boolean().optional().describe('Mark every incoming message as read'),
        antiCall: z.boolean().optional().describe('Reject incoming calls'),
        antiCallBlock: z.boolean().optional().describe('Also block callers'),
        antiCallMessage: z.string().optional().describe('Message sent to a rejected caller ("" = none)'),
        autoReplyMessage: z.string().optional().describe('The fixed reply used in "message" mode'),
        autoReplyMessageEveryHours: z.number().min(0).optional().describe('Message mode: send the fixed reply at most once per chat in this many hours'),
        autoReply: z.boolean().optional().describe('Turn automatic replies on/off'),
        autoReplyMode: z.enum(['ai', 'agent', 'keywords', 'message']).optional().describe('ai = built-in AI replies; agent = queue messages for an external agent (you) to answer; keywords = FAQ rules only; message = one fixed reply'),
        autoReplyGroups: z.boolean().optional().describe('Also reply in groups when the bot is mentioned or replied to'),
        autoReplyCooldownSeconds: z.number().min(0).max(120).optional().describe('Wait this long for more messages before replying once'),
        humanTakeoverMinutes: z.number().min(0).optional().describe('Pause the bot in a chat for N minutes after the owner replies manually (0 = never)'),
        autoReplyTyping: z.boolean().optional(),
        autoReplyReadMessages: z.boolean().optional(),
        autoReplyIgnore: z.array(z.string()).optional().describe('Numbers / group JIDs never auto-replied'),
        autoReplyOnly: z.array(z.string()).optional().describe('If non-empty, only these numbers / group JIDs are auto-replied'),
        agentAckMessage: z.string().optional().describe('Agent mode: instant acknowledgement sent while the agent works ("" = none)'),
        agentFallbackSeconds: z.number().min(0).optional().describe('Agent mode: built-in AI replies if no agent answered after N seconds (0 = never)'),
        autoReplyErrorMessage: z.string().optional(),
        understandMedia: z.boolean().optional().describe('Transcribe customer voice notes and show images to the AI'),
        webhookUrl: z.string().optional().describe('POSTed for every message queued in agent mode ("" = off)'),
        webhookSecret: z.string().optional().describe('HMAC-SHA256 secret for the X-Signature-256 header')
    }, a => actions.updateSettings(a));

    tool('set_ai_provider', 'Configure the built-in AI used for automatic replies. Providers: anthropic, openai, gemini, groq, openrouter, deepseek, ollama, custom (OpenAI-compatible baseUrl).', {
        provider: z.enum(['anthropic', 'openai', 'gemini', 'groq', 'openrouter', 'deepseek', 'ollama', 'custom']).optional(),
        apiKey: z.string().optional().describe('API key ("" = fall back to environment variable)'),
        model: z.string().optional().describe('Model id ("" = provider default)'),
        baseUrl: z.string().optional().describe('Custom API base URL (OpenAI-compatible for custom/ollama)'),
        maxTokens: z.number().int().min(64).max(64000).optional(),
        temperature: z.number().min(0).max(2).optional().describe('Ignored for Anthropic'),
        effort: z.enum(['low', 'medium', 'high']).optional().describe('Anthropic effort level (default low, good for chat)'),
        historyLength: z.number().int().min(2).max(100).optional().describe('Messages of conversation memory per chat'),
        vision: z.boolean().optional().describe('Send customer images to the AI (needs a vision-capable model)'),
        transcriptionProvider: z.enum(['auto', 'openai', 'groq', 'gemini', 'off']).optional().describe('Voice-note transcription. auto = main provider if it can, else any GROQ/OPENAI/GEMINI key in env'),
        transcriptionApiKey: z.string().optional().describe('Key for the transcription provider ("" = reuse main key / env)'),
        transcriptionModel: z.string().optional()
    }, a => actions.setAi(a));

    // ---- linking WhatsApp -------------------------------------------------------------------
    tool('get_link_status', 'Is WhatsApp linked? If not, returns the current pairing code (if one was requested) and whether a QR code is available at /pair.', {}, () => actions.linkInfo(false), { readOnlyHint: true });

    tool('request_pairing_code', 'Link WhatsApp without a QR: get an 8-character pairing code for the bot\'s phone number. The owner enters it in WhatsApp → Linked devices → Link with phone number instead.', {
        number: z.string().describe('The bot\'s WhatsApp number in international format, e.g. 254712345678')
    }, a => actions.requestPairingCode(a.number));

    tool('broadcast_to_groups', 'Send one text message to every group the bot is in (one by one, with a pause between groups). Runs in the background; check progress with get_broadcast_status.', {
        text: z.string().describe('The message to send'),
        delaySeconds: z.number().min(2).max(60).optional().describe('Pause between groups (default 4)')
    }, a => actions.broadcastGroups(a));
    tool('get_broadcast_status', 'Progress of the last group broadcast.', {}, () => actions.broadcastStatus(), { readOnlyHint: true });

    // ---- businesses -------------------------------------------------------------------------
    tool('list_businesses', 'List business profiles (instructions sets), the active one and per-chat assignments.', {}, () => actions.listBusinesses(), { readOnlyHint: true });

    tool('get_business', 'Full business profile: AI instructions, FAQs, opening hours.', {
        id: z.string().optional().describe('Business id (default: active business)')
    }, a => actions.getBusiness(a.id), { readOnlyHint: true });

    tool('upsert_business', 'Create or update a business profile. Fields not passed are kept. faqs replaces the whole FAQ list.', {
        id: z.string().optional().describe('Id (slug). Omit to derive from name'),
        name: z.string().optional(),
        instructions: z.string().optional().describe('System instructions for the AI: who you are, products, prices, tone, policies'),
        language: z.string().optional().describe('Default reply language'),
        faqs: z.array(faqSchema).optional(),
        hours: hoursSchema.optional()
    }, a => {
        if (!a.id && !a.name) throw new Error('Pass id or name');
        return actions.upsertBusiness(a);
    });

    tool('delete_business', 'Delete a business profile.', { id: z.string() }, a => actions.deleteBusiness(a.id), { destructiveHint: true });

    tool('set_active_business', 'Choose which business profile answers by default.', { id: z.string() }, a => actions.setActiveBusiness(a.id));

    tool('assign_business_to_chat', 'Make a specific chat (customer or group) use a different business profile. Omit businessId to remove the override.', {
        chat, businessId: z.string().optional()
    }, a => actions.assignBusiness(a.chat, a.businessId));

    // ---- conversations ----------------------------------------------------------------------
    tool('list_chats', 'Recent chats, newest first.', {
        limit: z.number().int().min(1).max(200).optional(),
        onlyUnread: z.boolean().optional()
    }, a => actions.listChats(a), { readOnlyHint: true });

    tool('get_messages', 'Recent messages of a chat (oldest first).', {
        chat, limit: z.number().int().min(1).max(60).optional()
    }, a => actions.getMessages(a.chat, a.limit), { readOnlyHint: true });

    tool('get_pending_messages', 'Customer messages waiting for an agent reply (agent mode). Answer each with reply.', {
        limit: z.number().int().min(1).max(200).optional()
    }, a => actions.listPending(a.limit), { readOnlyHint: true });

    tool('reply', 'Reply to a customer chat as the business. Marks that chat\'s pending messages as handled.', {
        chat,
        text: z.string().min(1).describe('Message text (WhatsApp formatting: *bold* _italic_)'),
        quoteMessageId: z.string().optional().describe('Message id to quote')
    }, a => actions.reply(a.chat, a.text, a.quoteMessageId));

    tool('send_message', 'Send a new text message to any number or group.', {
        to: chat, text: z.string().min(1)
    }, a => actions.sendMessage(a.to, a.text));

    tool('send_media', 'Send an image, video, audio or document from a public URL.', {
        to: chat,
        url: z.string().url(),
        type: z.enum(['image', 'video', 'audio', 'document']).optional(),
        caption: z.string().optional(),
        fileName: z.string().optional(),
        mimetype: z.string().optional()
    }, a => actions.sendMedia(a.to, a));

    server.registerTool('get_message_media', {
        description: 'See the image or hear (transcribed) the voice note of a customer message. Use the ids in mediaMessageIds from get_pending_messages, or message ids from get_messages.',
        inputSchema: { messageId: z.string() },
        annotations: { readOnlyHint: true }
    }, async ({ messageId }) => {
        try {
            const media = await actions.getMessageMedia(messageId);
            const content = [];
            if (media.image) content.push({ type: 'image', data: media.image.data, mimeType: media.image.mime });
            if (media.transcript !== undefined) content.push({ type: 'text', text: media.transcript === null ? 'Voice note (no transcription provider configured: set one with set_ai_provider)' : `Voice note transcript: ${media.transcript}` });
            return { content };
        } catch (e) { return fail(e); }
    });

    tool('react', 'React to a message with an emoji.', {
        chat, messageId: z.string(), emoji: z.string()
    }, a => actions.react(a.chat, a.messageId, a.emoji));

    tool('mark_handled', 'Remove pending messages without replying. Pass a message id or a chat.', {
        idOrChat: z.string()
    }, a => actions.markHandled(a.idOrChat));

    tool('pause_chat', 'Stop automatic replies in one chat (human takeover).', {
        chat, minutes: z.number().min(0).optional().describe('0/omitted = until resumed')
    }, a => actions.pauseChat(a.chat, a.minutes));

    tool('resume_chat', 'Resume automatic replies in a chat.', { chat }, a => actions.resumeChat(a.chat));

    tool('draft_ai_reply', 'Ask the built-in AI for a reply WITHOUT sending it (preview / test the business instructions).', {
        chat: chat.optional(),
        text: z.string().optional().describe('A customer message to answer (added after the chat history)')
    }, a => actions.draftReply(a.chat, a.text), { readOnlyHint: true });

    tool('clear_ai_memory', 'Forget the AI conversation memory for one chat (or all chats).', {
        chat: chat.optional()
    }, a => actions.clearMemory(a.chat));

    return server;
}

module.exports = { buildMcpServer };
