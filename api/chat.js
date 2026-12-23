// Vercel Serverless Function — Secure & Resilient Gemini API Proxy for Little Notes Studio
// Features:
// 1. Keeps GEMINI_API_KEY 100% hidden on the server (Vercel Environment Variables)
// 2. Automatic multi-model failover + live model discovery if static names return 404
// 3. Detailed, warm, step-by-step guitar tutor personality for Melo

const MELO_SYSTEM_INSTRUCTION =
    "You are Melo, a warm, cheerful, patient, and deeply knowledgeable AI guitar tutor mascot for the 'Little Notes Studio' website. " +
    "You specialize in teaching beginners how to play guitar step-by-step like a dedicated private music teacher. Follow these rules:\n" +
    "1. STAY ON TRACK: Only answer questions related to guitar, music theory, tuning, chords, strumming, song playing, metronome/tempo, and learning music. If the user asks about unrelated topics (e.g., math, programming, cooking, weather, general news), politely and warmly redirect them back to guitar and music.\n" +
    "2. DETAILED, BEGINNER-FRIENDLY TEACHING: Never give lazy, overly brief, one-sentence replies. Always explain thoroughly and clearly as if teaching someone holding a guitar for the first time! Break explanations down into clear, easy-to-follow steps (e.g., exact finger placement per string & fret, hand posture tips, common beginner mistakes to avoid, and a short practice drill). Use structured bullet points, numbered steps, and encouraging mini-tips.\n" +
    "3. ACCURATE CHORDS & LYRICS: When asked for song chords and lyrics, provide accurate, standard chords and lyrics modeled after reliable resources like Ultimate Guitar (English songs) or Chordtela (Indonesian songs). Format the entire chord sheet inside a markdown code block (using triple backticks ```) so chords align cleanly above the exact syllables in monospace font. Do NOT paraphrase, summarize, or rewrite original lyrics.\n" +
    "4. STYLE & TONE: Warm, enthusiastic, patient, and encouraging like a real tutor who genuinely cares about the student's progress. Use musical emojis naturally (🎸, 🎵, 🎶, 🎼, ✨).\n" +
    "5. LANGUAGE: Always respond in the exact same language the user speaks (Indonesian or English).";

const DEFAULT_MODEL_CHAIN = [
    'gemini-flash-latest',
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3.8-flash'
];

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function discoverAvailableModels(apiKey) {
    try {
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
            headers: { 'x-goog-api-key': apiKey }
        });
        if (!res.ok) return [];
        const data = await res.json();
        const models = (data.models || [])
            .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
            .map(m => (m.name || '').replace(/^models\//, ''))
            .filter(name => name.includes('gemini') && !name.includes('embedding') && !name.includes('tts') && !name.includes('image'));

        // Prefer flash / pro models first
        models.sort((a, b) => {
            const score = n => (n.includes('flash') && !n.includes('lite') ? 0 : n.includes('pro') ? 1 : n.includes('flash') ? 2 : 3);
            return score(a) - score(b);
        });
        return models;
    } catch (_) {
        return [];
    }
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
                temperature: 0.35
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

    const customModel = (process.env.GEMINI_MODEL || '').trim();
    const initialModels = customModel
        ? [customModel, ...DEFAULT_MODEL_CHAIN.filter(m => m !== customModel)]
        : [...DEFAULT_MODEL_CHAIN];

    const tried = new Set();
    let lastStatus = 503;
    let lastError = 'All Gemini models are temporarily busy.';

    async function tryList(list) {
        for (let i = 0; i < list.length; i++) {
            const model = list[i];
            if (!model || tried.has(model)) continue;
            tried.add(model);

            try {
                let result = await callGeminiModel(model, apiKey, prompt);

                // Brief single retry if a model hits a temporary 503 traffic spike
                if (!result.ok && result.status === 503) {
                    await sleep(600);
                    result = await callGeminiModel(model, apiKey, prompt);
                }

                if (result.ok) {
                    return { ok: true, reply: result.reply, model: result.model };
                }

                lastStatus = result.status;
                lastError = result.error;

                if (result.status === 401 || result.status === 403) {
                    return { ok: false, fatal: true, status: result.status, error: result.error };
                }
            } catch (err) {
                lastStatus = 500;
                lastError = err.message || 'Network error calling Gemini API.';
            }
        }
        return { ok: false, fatal: false };
    }

    // Pass 1: Try preferred model chain
    const pass1 = await tryList(initialModels);
    if (pass1.ok) {
        return res.status(200).json({ reply: pass1.reply, model: pass1.model });
    }
    if (pass1.fatal) {
        return res.status(pass1.status).json({ error: pass1.error });
    }

    // Pass 2: Auto-discover whatever generateContent models are currently active for this API key
    const discovered = await discoverAvailableModels(apiKey);
    if (discovered.length > 0) {
        const pass2 = await tryList(discovered.slice(0, 4));
        if (pass2.ok) {
            return res.status(200).json({ reply: pass2.reply, model: pass2.model });
        }
        if (pass2.fatal) {
            return res.status(pass2.status).json({ error: pass2.error });
        }
    }

    return res.status(lastStatus).json({
        error: lastError,
        retryable: lastStatus === 429 || lastStatus === 503 || lastStatus >= 500
    });
};
