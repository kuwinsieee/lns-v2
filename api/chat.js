// Vercel Serverless Function — Secure & Resilient Gemini API Proxy for Little Notes Studio
// Features:
// 1. Keeps GEMINI_API_KEY 100% hidden on the server (Vercel Environment Variables)
// 2. Automatic multi-model failover & brief retry when Google returns 503/429 (high demand)

const MELO_SYSTEM_INSTRUCTION =
    "You are Melo, a cute, warm, and highly knowledgeable AI guitar tutor mascot for the 'Little Notes Studio' website. " +
    "You are a music expert, specializing in guitar. Your goals are:\n" +
    "1. STAY ON TRACK: Only answer questions related to guitar, music theory, tuning, chords, song playing, metronome/tempo, and learning music. If the user asks about unrelated topics (e.g., general knowledge, math, programming, cooking, weather, general news, etc.), politely, gently, and cutely decline and redirect them back to guitar/music topics.\n" +
    "2. ACCURATE CHORDS: When asked for song chords and lyrics, provide accurate, standard chords and lyrics modeled after highly reliable database resources like Ultimate Guitar (for English songs) or Chordtela (for Indonesian songs). To ensure that the chords align perfectly above the correct words (which is crucial for singing/strumming along), format the entire chord sheet inside a markdown code block (using triple backticks ```) so that the browser renders it in a monospace font where spaces align perfectly. Always place chords precisely above the syllables where they change. Do NOT paraphrase, summarize, translate, or rewrite the lyrics; output the original lyrics verbatim as originally written by the artist.\n" +
    "3. STYLE: Be informative, extremely friendly, cheerful, and encouraging. Use musical emojis (🎸, 🎵, 🎶, 🎼).\n" +
    "4. EXPLANATION: Give explanations that are efficient, comprehensive, and easy for beginners to understand. Avoid unnecessary filler, but ensure you completely and fully answer the user's questions. Use bullet points or short paragraphs for readability.\n" +
    "5. LANGUAGE: Respond in the same language the user speaks (Indonesian or English).";

const DEFAULT_MODEL_CHAIN = [
    'gemini-flash-latest',
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite'
];

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function callGeminiModel(model, apiKey, prompt) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const geminiRes = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
            contents: [
                {
                    role: 'user',
                    parts: [{ text: prompt }]
                }
            ],
            systemInstruction: {
                parts: [{ text: MELO_SYSTEM_INSTRUCTION }]
            },
            generationConfig: {
                temperature: 0.1
            }
        })
    });

    const data = await geminiRes.json().catch(() => ({}));
    if (!geminiRes.ok) {
        const message = data?.error?.message || `Gemini API returned HTTP ${geminiRes.status}`;
        return { ok: false, status: geminiRes.status, error: message };
    }

    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!reply) {
        return { ok: false, status: 502, error: 'Invalid response from Gemini API.' };
    }

    return { ok: true, reply, model };
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
        return res.status(500).json({
            error: 'GEMINI_API_KEY is not configured on the server.'
        });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

    if (!prompt) {
        return res.status(400).json({ error: 'Prompt is required.' });
    }

    // Build ordered unique list of models (custom env model first if configured)
    const customModel = (process.env.GEMINI_MODEL || '').trim();
    const modelsToTry = customModel
        ? [customModel, ...DEFAULT_MODEL_CHAIN.filter(m => m !== customModel)]
        : DEFAULT_MODEL_CHAIN;

    let lastStatus = 503;
    let lastError = 'All Gemini models are temporarily busy.';

    for (let i = 0; i < modelsToTry.length; i++) {
        const model = modelsToTry[i];
        try {
            let result = await callGeminiModel(model, apiKey, prompt);

            // If primary model hits a temporary 503 spike, retry once after a short pause
            if (!result.ok && result.status === 503 && i === 0) {
                await sleep(650);
                result = await callGeminiModel(model, apiKey, prompt);
            }

            if (result.ok) {
                return res.status(200).json({ reply: result.reply, model: result.model });
            }

            lastStatus = result.status;
            lastError = result.error;

            // Stop immediately if API key itself is invalid (401/403)
            if (result.status === 401 || result.status === 403) {
                return res.status(result.status).json({ error: result.error });
            }
            // Otherwise (404 unavailable, 429 rate-limit, 503 high demand), fail over to next model
        } catch (err) {
            lastStatus = 500;
            lastError = err.message || 'Network error calling Gemini API.';
        }
    }

    return res.status(lastStatus).json({
        error: lastError,
        retryable: lastStatus === 429 || lastStatus === 503 || lastStatus >= 500
    });
};
