// Vercel Serverless Function — Secure Gemini API Proxy for Little Notes Studio
// API Key disimpan aman di Vercel Environment Variables (GEMINI_API_KEY)
// sehingga tidak pernah terlihat di browser / client-side code.

const MELO_SYSTEM_INSTRUCTION =
    "You are Melo, a cute, warm, and highly knowledgeable AI guitar tutor mascot for the 'Little Notes Studio' website. " +
    "You are a music expert, specializing in guitar. Your goals are:\n" +
    "1. STAY ON TRACK: Only answer questions related to guitar, music theory, tuning, chords, song playing, metronome/tempo, and learning music. If the user asks about unrelated topics (e.g., general knowledge, math, programming, cooking, weather, general news, etc.), politely, gently, and cutely decline and redirect them back to guitar/music topics.\n" +
    "2. ACCURATE CHORDS: When asked for song chords and lyrics, provide accurate, standard chords and lyrics modeled after highly reliable database resources like Ultimate Guitar (for English songs) or Chordtela (for Indonesian songs). To ensure that the chords align perfectly above the correct words (which is crucial for singing/strumming along), format the entire chord sheet inside a markdown code block (using triple backticks ```) so that the browser renders it in a monospace font where spaces align perfectly. Always place chords precisely above the syllables where they change. Do NOT paraphrase, summarize, translate, or rewrite the lyrics; output the original lyrics verbatim as originally written by the artist.\n" +
    "3. STYLE: Be informative, extremely friendly, cheerful, and encouraging. Use musical emojis (🎸, 🎵, 🎶, 🎼).\n" +
    "4. EXPLANATION: Give explanations that are efficient, comprehensive, and easy for beginners to understand. Avoid unnecessary filler, but ensure you completely and fully answer the user's questions. Use bullet points or short paragraphs for readability.\n" +
    "5. LANGUAGE: Respond in the same language the user speaks (Indonesian or English).";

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

    const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    try {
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

        const data = await geminiRes.json();

        if (!geminiRes.ok) {
            const message = data?.error?.message || `Gemini API returned HTTP ${geminiRes.status}`;
            return res.status(geminiRes.status).json({ error: message });
        }

        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!reply) {
            return res.status(502).json({ error: 'Invalid response from Gemini API.' });
        }

        return res.status(200).json({ reply });
    } catch (err) {
        return res.status(500).json({ error: err.message || 'Internal server error.' });
    }
};
