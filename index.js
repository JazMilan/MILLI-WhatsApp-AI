require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini with a reliable Lite model for better quota
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
    model: "gemini-flash-lite-latest",
    systemInstruction: "You are MILLI, a witty and extremely concise AI. Your creator is JazMilan. Answer instantly and keep it short."
});

// Memory storage: Keyed by user ID
const conversationMemory = {};
const MAX_MEMORY = 10; // Keep last 10 messages for context

// Check API Key
if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'your_gemini_api_key_here') {
    console.warn('[WARNING] GEMINI_API_KEY is missing or invalid in your .env file!');
} else {
    console.log('[LOG] Gemini API Key found.');
}

// Initialize WhatsApp Client
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-extensions',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu',
            '--disable-software-rasterizer',
            '--single-process'
        ],
        protocolTimeout: 300000,
    }
});

client.on('qr', (qr) => {
    console.log('QR RECEIVED', qr);
    qrcode.generate(qr, { small: true });
    console.log('Scan the QR code above to log in to MILLI.');
});

let myNumber = null;

client.on('ready', () => {
    myNumber = client.info.wid._serialized;
    console.log('---------------------------');
    console.log('MILLI IS READY AND ONLINE!');
    console.log(`OWNER ID: ${myNumber}`);
    console.log('---------------------------');
    console.log('Restricted Mode: Only JazMilan can trigger MILLI.');
});

client.on('authenticated', () => {
    console.log('[LOG] WhatsApp Authentication successful.');
});

client.on('auth_failure', (msg) => {
    console.error('[ERROR] WhatsApp Authentication failed:', msg);
});

client.on('disconnected', (reason) => {
    console.log('[WARNING] WhatsApp disconnected!', reason);
});

async function handleMessage(msg) {
    // 1. IGNORE STATUS UPDATES
    if (msg.from === 'status@broadcast') {
        return;
    }

    // 2. EXPANDED TRIGGER (JazMilan, Milan, or Milli - Case-Insensitive)
    const triggerRegex = /\b(JazMilan|Milan|Milli)\b/gi;
    if (triggerRegex.test(msg.body)) {
        console.log(`[LOG] Triggered by: ${msg.from} | Content: "${msg.body}"`);

        // --- OPTIMIZATION: Immediate "Typing" Indicator ---
        try {
            const chat = await msg.getChat();
            await chat.sendStateTyping();
        } catch (e) {
            console.warn('[WARN] Could not send typing state:', e.message);
        }

        // Remove ANY of the triggers and punctuation from the start/end of the query
        let query = msg.body.replace(triggerRegex, '').replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').trim();

        if (!query) {
            msg.reply('Yes? I am MILLI. I am here and ready to learn with you!');
            return;
        }

        console.log(`[DEBUG] AI Query: "${query}"`);

        // Manage Memory
        if (!conversationMemory[msg.from]) {
            conversationMemory[msg.from] = [];
        }
        const history = conversationMemory[msg.from];

        // Format history for Gemini
        const chatSession = model.startChat({
            history: history,
        });

        let attempts = 0;
        const maxAttempts = 3;
        let baseDelay = 2000; // 2 seconds

        while (attempts < maxAttempts) {
            try {
                const result = await chatSession.sendMessage(query);
                const response = await result.response;
                const text = response.text();

                // Add to history (limit size)
                history.push({ role: "user", parts: [{ text: query }] });
                history.push({ role: "model", parts: [{ text: text }] });
                if (history.length > MAX_MEMORY * 2) {
                    history.splice(0, 2); // Remove oldest exchange
                }

                msg.reply(text);
                console.log('[DEBUG] AI Response sent successfully.');
                break;
            } catch (error) {
                attempts++;
                console.error(`[ERROR] Attempt ${attempts} failed:`, error.message);

                const isRetryable = error.message.includes('503') || error.message.includes('fetch failed') || error.message.includes('high demand');

                if (isRetryable && attempts < maxAttempts) {
                    const delay = baseDelay * attempts;
                    console.log(`[LOG] Service busy. Retrying in ${delay / 1000}s...`);
                    await new Promise(res => setTimeout(res, delay));
                } else if (error.message.includes('429') || error.message.includes('quota')) {
                    // Extract retry time if possible
                    const match = error.message.match(/retry in ([\d.]+)s/);
                    const seconds = match ? Math.ceil(parseFloat(match[1])) : "60";
                    msg.reply(`I'm a bit "out of breath" (Quota limit). Please wait about ${seconds} seconds before asking again!`);
                    break;
                } else {
                    msg.reply('I am having a moment of high demand. Please try again in 30 seconds.');
                    break;
                }
            }
        }
    }
}

// Listen for incoming messages
client.on('message', handleMessage);

// Also listen for messages you send yourself (useful for testing)
client.on('message_create', (msg) => {
    if (msg.fromMe) handleMessage(msg);
});

client.initialize().catch(err => {
    console.error('[FATAL] Failed to initialize WhatsApp client:', err);
});
