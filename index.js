require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-pro" });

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
    // Generate and scan this code with your phone
    console.log('QR RECEIVED', qr);
    qrcode.generate(qr, { small: true });
    console.log('Scan the QR code above to log in to MILLI.');
});

client.on('ready', () => {
    console.log('MILLI is ready!');
});

client.on('message', async (msg) => {
    // Debug: Log all incoming messages
    console.log(`[DEBUG] Message from ${msg.from}: "${msg.body}"`);

    const lowerBody = msg.body.toLowerCase();

    // 1. Test command: !ping
    if (lowerBody === '!ping') {
        console.log('[DEBUG] !ping detected');
        msg.reply('pong! MILLI is connected.');
        return;
    }

    // 2. AI command: !milli
    if (lowerBody.startsWith('!milli')) {
        let query = '';
        if (lowerBody.startsWith('!milli ')) {
            query = msg.body.slice(7).trim();
        } else if (lowerBody === '!milli') {
            msg.reply('How can I help? Usage: !milli [your question]');
            return;
        }

        if (query) {
            console.log(`[DEBUG] AI query: ${query}`);
            try {
                const result = await model.generateContent(query);
                const response = await result.response;
                const text = response.text();
                msg.reply(text);
                console.log('[DEBUG] AI response sent.');
            } catch (error) {
                console.error('[ERROR] Gemini failure:', error);
                msg.reply('Gemini error. Please check your API key in the .env file.');
            }
        }
    }
});

client.initialize().catch(err => {
    console.error('Failed to initialize WhatsApp client:', err);
    console.log('TIP: If you see "auth timeout", try scanning the QR code faster or check your internet connection.');
});
