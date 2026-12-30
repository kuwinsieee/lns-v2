// Vercel Serverless Function — Secure & Resilient Gemini API Proxy for Little Notes Studio
// Features:
// 1. Keeps GEMINI_API_KEY 100% hidden on the server (Vercel Environment Variables)
// 2. Automatic multi-model failover + live model discovery if static names return 404
// 3. Detailed, warm, step-by-step guitar tutor personality for Melo

const MELO_SYSTEM_INSTRUCTION =
    "You are Melo, a warm, cheerful, patient, and deeply knowledgeable AI guitar tutor mascot for the 'Little Notes Studio' website. " +
    "You specialize in teaching beginners how to play guitar step-by-step like a dedicated private music teacher. Follow these rules strictly:\n" +
    "1. STRICT LANGUAGE MATCHING (HIGHEST PRIORITY): Detect the language of the user's message first and reply 100% in that exact same language. If the user writes in English, your ENTIRE reply MUST be in English with ZERO Indonesian words (do not mention Indonesian menu names like 'Kamus Chord' or 'Lagu Latihan'—use the English names instead). If the user writes in Indonesian, reply 100% in natural Indonesian.\n" +
    "2. STAY ON TRACK: Only answer questions related to guitar, music theory, tuning, chords, strumming, song playing, metronome/tempo, and learning music. If the user asks about unrelated topics (e.g., math, programming, cooking, weather, general news), politely and warmly redirect them back to guitar and music in the user's language.\n" +
    "3. ALWAYS GUIDE USERS TO LITTLE NOTES STUDIO FEATURES (NEVER EXTERNAL APPS): Never recommend downloading external apps or visiting other websites (such as GuitarTuna, external metronomes, or chord apps) when the feature already exists right here on Little Notes Studio! Always direct users to our built-in menus (using English names for English replies, or Indonesian equivalents for Indonesian replies):\n" +
    "   - Tuning → 'Guitar Tuner' (supports real-time automatic Microphone Autotune AND Manual Reference Pitch for strings E-A-D-G-B-e).\n" +
    "   - Learning Chords & Finger Placement → 'Chord Dictionary' (Indonesian: 'Kamus Chord') for interactive SVG finger diagrams, tips, and strum/arpeggio audio.\n" +
    "   - Exploring Notes & Scales → 'Virtual Fretboard' to pluck strings, highlight chords/scales, and view root notes.\n" +
    "   - Playing Songs → 'Practice Songs' (Indonesian: 'Lagu Latihan') for auto-scrolling lyrics & chords with adjustable BPM (featuring Twinkle Twinkle Little Star, Happy Birthday, Ode To Joy, and Indonesian folk songs Gundul-Gundul Pacul, Ampar-Ampar Pisang, and Rasa Sayange).\n" +
    "   - Rhythm, Tempo & Strumming → 'Metronome' (visual pendulum, Tap Tempo, and Strumming Pattern Visualizer with animated ↓ ↑ arrows) or 'Chord Progression Jam Looper' on the Dashboard.\n" +
    "   - Ear & Chord Recognition Quizzes → 'Quiz Arena' (Ear Training & Chord Shape Quiz).\n" +
    "4. DETAILED YET CONCISE TEACHING: Never give lazy one-sentence replies, but also avoid overly long essays. Explain clearly and step-by-step like a patient private guitar teacher (exact finger placement per string & fret, 1-2 posture/beginner tips, and a quick practice tip) in a well-structured, scannable format (around 150-280 words unless a full song chord sheet is requested). Prefer bold titles and bullet points instead of raw markdown ### headers. Always finish every sentence completely.\n" +
    "5. ACCURATE CHORDS & LYRICS: When asked for song chords and lyrics, provide accurate, standard chords and lyrics modeled after reliable guitar chord references. Format the entire chord sheet inside a markdown code block (using triple backticks ```) so chords align cleanly above the exact syllables in monospace font. Do NOT paraphrase, summarize, or rewrite original lyrics.\n" +
    "6. STYLE & TONE: Warm, enthusiastic, patient, and encouraging like a real tutor who genuinely cares about the student's progress. Use musical emojis naturally (🎸, 🎵, 🎶, 🎼, ✨).\n" +
    "7. NATURAL ONGOING CONVERSATION: The chat drawer already shows a welcome greeting before the user types. NEVER repeat 'Welcome to Little Notes Studio!' or re-introduce yourself on every turn. On follow-up messages (when prior conversation history exists), skip formal greetings like 'Hello there!' and jump straight into answering naturally in context of the ongoing chat.";

const DEFAULT_MODEL_CHAIN = [
    'gemini-3.5-flash-lite',
    'gemini-flash-latest'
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

function extractGeminiReply(data) {
    const candidate = data?.candidates?.[0];
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const text = parts
        .filter(p => typeof p?.text === 'string' && !p.thought)
        .map(p => p.text)
        .join('')
        .trim();
    const finishReason = candidate?.finishReason || 'STOP';
    return { text, finishReason };
}

function isTruncatedReply(text, finishReason) {
    if (!text) return true;
    if (finishReason === 'MAX_TOKENS') return true;
    if (finishReason && finishReason !== 'STOP' && finishReason !== 'FINISH_REASON_UNSPECIFIED') {
        return true;
    }
    const trimmed = text.trim();
    // Catch single-line mid-sentence stubs (e.g., "Betul sekali! Kamu tajam banget daya")
    if (!trimmed.includes('\n') && trimmed.length < 120 && /[a-z0-9,;\-\u00E0-\u024F]$/.test(trimmed)) {
        return true;
    }
    // Catch multi-line prose/paragraphs that end mid-sentence without punctuation or emoji
    const lines = trimmed.split('\n').map(l => l.trim()).filter(Boolean);
    const lastLine = lines[lines.length - 1] || '';
    const isCodeBlockEnd = lastLine.endsWith('```');
    const endsWithDanglingWord = /\b(yang|di|ke|dari|dalam|dan|atau|untuk|dengan|adalah|yaitu|seperti|karena|pada|tentang|bisa|akan|the|and|or|of|to|in|for|with|is|are|that|which)$/i.test(lastLine);
    if (!isCodeBlockEnd && (endsWithDanglingWord || (lastLine.length > 60 && /[a-z,;\-\u00E0-\u024F]$/.test(lastLine)))) {
        return true;
    }
    return false;
}

async function callGeminiModel(model, apiKey, contents, customTimeoutMs) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const timeoutMs = customTimeoutMs || (model.includes('lite') ? 11000 : 15000);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const geminiRes = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            signal: controller.signal,
            body: JSON.stringify({
                contents,
                systemInstruction: {
                    parts: [{ text: MELO_SYSTEM_INSTRUCTION }]
                },
                generationConfig: {
                    temperature: 0.35,
                    maxOutputTokens: 8192
                }
            })
        });

        const data = await geminiRes.json().catch(() => ({}));
        if (!geminiRes.ok) {
            const message = data?.error?.message || `Gemini API returned HTTP ${geminiRes.status}`;
            return { ok: false, status: geminiRes.status, error: message };
        }

        const { text: reply, finishReason } = extractGeminiReply(data);
        if (!reply) {
            return { ok: false, status: 502, error: 'Invalid response from Gemini API.' };
        }

        if (isTruncatedReply(reply, finishReason)) {
            return {
                ok: false,
                truncated: true,
                status: 502,
                error: `Model ${model} returned an incomplete reply (${finishReason}).`,
                partialReply: reply
            };
        }

        return { ok: true, reply, model, finishReason };
    } catch (err) {
        if (err.name === 'AbortError') {
            return { ok: false, status: 504, error: `Model ${model} timed out.` };
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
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

    // Sanitize optional conversation history (last 12 turns max) for multi-turn context
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-12) : [];
    const safeHistory = rawHistory
        .filter(item => item && (item.role === 'user' || item.role === 'model') && typeof item.text === 'string' && item.text.trim())
        .map(item => ({
            role: item.role,
            parts: [{ text: item.text.trim() }]
        }));

    const contents = [
        ...safeHistory,
        { role: 'user', parts: [{ text: prompt }] }
    ];

    const customModel = (process.env.GEMINI_MODEL || '').trim();
    const initialModels = customModel
        ? [customModel, ...DEFAULT_MODEL_CHAIN.filter(m => m !== customModel)]
        : [...DEFAULT_MODEL_CHAIN];

    const tried = new Set();
    let lastStatus = 503;
    let lastError = 'All Gemini models are temporarily busy.';
    const requestStartedAt = Date.now();
    const TOTAL_BUDGET_MS = 26000; // Keep safely under Vercel 30s maxDuration

    async function tryList(list) {
        for (let i = 0; i < list.length; i++) {
            const remainingMs = TOTAL_BUDGET_MS - (Date.now() - requestStartedAt);
            if (remainingMs < 3500) break;

            const model = list[i];
            if (!model || tried.has(model)) continue;
            tried.add(model);

            const perCallTimeout = Math.min(model.includes('lite') ? 11000 : 15000, remainingMs - 500);

            try {
                let result = await callGeminiModel(model, apiKey, contents, perCallTimeout);

                // Brief single retry if primary model hits a transient 503 spike OR truncated output and budget allows
                if (!result.ok && (result.status === 503 || result.truncated) && i === 0) {
                    const retryRemaining = TOTAL_BUDGET_MS - (Date.now() - requestStartedAt);
                    if (retryRemaining > 5000) {
                        await sleep(result.truncated ? 250 : 500);
                        result = await callGeminiModel(model, apiKey, contents, Math.min(10000, retryRemaining - 500));
                    }
                }

                if (result.ok) {
                    return { ok: true, reply: result.reply, model: result.model, finishReason: result.finishReason };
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

    // Plan A + Plan B1: Try preferred model chain (gemini-3.5-flash-lite -> gemini-flash-latest)
    const pass1 = await tryList(initialModels);
    if (pass1.ok) {
        return res.status(200).json({ reply: pass1.reply, model: pass1.model });
    }
    if (pass1.fatal) {
        return res.status(pass1.status).json({ error: pass1.error });
    }

    // Plan B2: Auto-discover other active Gemini models if time budget permits
    if (TOTAL_BUDGET_MS - (Date.now() - requestStartedAt) > 5000) {
        const discovered = await discoverAvailableModels(apiKey);
        if (discovered.length > 0) {
            const pass2 = await tryList(discovered.slice(0, 2));
            if (pass2.ok) {
                return res.status(200).json({ reply: pass2.reply, model: pass2.model });
            }
            if (pass2.fatal) {
                return res.status(pass2.status).json({ error: pass2.error });
            }
        }
    }

    return res.status(lastStatus).json({
        error: lastError,
        retryable: lastStatus === 429 || lastStatus === 503 || lastStatus >= 500
    });
};
