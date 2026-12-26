import { GoogleGenAI } from '@google/genai';
import { config } from '../config/index.js';

let geminiClient = null;
function getGemini() {
  if (!config.geminiApiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return geminiClient;
}

const SEVERE_PATTERNS = [
  /\b(fuck|fucking|fucker|fck|fckr|fuk|fukr|shit|bullshit|bitch|btch|asshole|ahole|bastard|dick|cunt|motherfucker|motherfckr|motherfcker|mthrfckr|mf|stfu|wtff?|stf)\b/i,
  /\b(idiot|moron|retard|loser|scumbag|trash\s+human|stupid\s+dog)\b/i,
  /\b(kill\s+yourself|kys|go\s+die|i\s+will\s+kill|hope\s+you\s+die|die\s+you)\b/i,
  /\b(madarchod|maderchod|mdrchd|behenchod|bhenchod|behnchod|bhnchd|bchd|betichod|betihod|btchd|chutiya|chutya|chut|chodu|chod|bhosdike|bhosdi|bhosd|bsdk|bdk|bkl|mkc|tmkc|harami|haramkhor|gaandu|gandu|gndu|gaand|gand|lodu|loda|lauda|laude|lund|lwda|lvd|randi|rndi|bhadwa|bhadwe|chinal|jhatu|jhaatu|kamina|kutti|kutta|kutte|sale\s+kutte|mc|bc)\b/i,
  /\b(fix(?:ed|er|ing)?\s+match|scam(?:mer)?\s+link|free\s+crypto|whatsapp\s+me\s+\+?\d|betting\s+tips|telegram\s+link)\b/i,
  /\b(terrorist|slur|nigger|faggot|chink|paki)\b/i,
];

const HATE_TARGET_PATTERN =
  /\b(hate|burn|attack|lynch|deport)\b.{0,24}\b(indians|australians|muslims|hindus|christians|sikhs|blacks|whites|women|girls|fans)\b/i;

function normalizeLeetspeak(text) {
  return text
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[*_.#\-]+/g, '')
    .replace(/(.)\1{2,}/g, '$1$1');
}

function collapseRepeats(text) {
  return text.toLowerCase().replace(/(.)\1+/g, '$1');
}

export function deterministicModeration(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { allowed: false, reason: 'Message cannot be empty.', source: 'validator' };
  }
  if (text.length > 320) {
    return { allowed: false, reason: 'Message exceeds 320 character limit.', source: 'validator' };
  }

  // Repeated character spam (e.g., "aaaaaaaaaaaa")
  if (/(.)\1{9,}/i.test(text)) {
    return { allowed: false, reason: 'Spam detected: excessive repeated characters.', source: 'heuristic' };
  }

  const normalized = normalizeLeetspeak(text);
  const collapsed = collapseRepeats(normalized);
  for (const pattern of SEVERE_PATTERNS) {
    if (pattern.test(text) || pattern.test(normalized) || pattern.test(collapsed)) {
      return {
        allowed: false,
        reason: 'Abusive, hateful, or spam language is not allowed in fan chat.',
        source: 'heuristic',
      };
    }
  }

  if (HATE_TARGET_PATTERN.test(text)) {
    return {
      allowed: false,
      reason: 'Hate speech or harassment targeting a group is not allowed.',
      source: 'heuristic',
    };
  }

  return { allowed: true, reason: null, source: 'heuristic' };
}

export async function moderateChatMessage(rawText) {
  const local = deterministicModeration(rawText);
  if (!local.allowed) {
    return local;
  }

  const ai = getGemini();
  if (!ai) {
    return { allowed: true, reason: null, source: 'heuristic' };
  }

  try {
    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: `Classify this live cricket fan chat message for moderation (supports English and Hinglish/Hindi in Latin script).
Allow friendly banter, cricket excitement, team cheering, mild sports disappointment (e.g., "terrible shot", "bad over", "oh no!").
Block profanity, Hindi/Hinglish slurs, vowel-dropped or misspelled abuses (like "fckr", "btchd", "lodu"), insults directed at people/players/fans, hate speech, threats, sexual content, or betting/scam spam.

Message: ${JSON.stringify(String(rawText).slice(0, 320))}

Respond ONLY with compact JSON: {"allowed": true|false, "reason": "short reason or null"}`,
      config: {
        temperature: 0,
        maxOutputTokens: 80,
      },
    });

    const txt = (response.text || '').trim();
    const jsonMatch = txt.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (typeof parsed.allowed === 'boolean') {
        return {
          allowed: parsed.allowed,
          reason: parsed.allowed
            ? null
            : String(parsed.reason || 'Flagged by AI moderation for abusive or inappropriate content.'),
          source: 'gemini',
        };
      }
    }
  } catch {
    // Graceful fail-open on transient LLM error because deterministic filter already passed
  }

  return { allowed: true, reason: null, source: 'heuristic' };
}
