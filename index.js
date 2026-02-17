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
        args: ['--no-sandbox'],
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
    if (msg.body.toLowerCase().startsWith('!milli ')) {
        const query = msg.body.slice(7);
        console.log(`Received query: ${query}`);
        
        try {
            const result = await model.generateContent(query);
            const response = await result.response;
            const text = response.text();
            msg.reply(text);
        } catch (error) {
            console.error('Error generating response:', error);
            msg.reply('Sorry, I encountered an error while processing your request.');
        }
    }
});

client.initialize();
