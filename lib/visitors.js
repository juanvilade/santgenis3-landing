'use strict';

// Known AI assistants and AI crawlers. Detection is by User-Agent token.
// Reverse-DNS verification is intentionally not done here: it would add a
// network lookup on document requests. The firewall proposal covers verified
// bots as a separate, optional control.
const AI_AGENTS = [
  [/GPTBot/i, 'GPTBot'],
  [/ChatGPT-User/i, 'ChatGPT-User'],
  [/OAI-SearchBot/i, 'OAI-SearchBot'],
  [/ClaudeBot/i, 'ClaudeBot'],
  [/Claude-SearchBot/i, 'Claude-SearchBot'],
  [/Claude-User/i, 'Claude-User'],
  [/anthropic-ai/i, 'anthropic-ai'],
  [/PerplexityBot/i, 'PerplexityBot'],
  [/Perplexity-User/i, 'Perplexity-User'],
  [/Google-Extended/i, 'Google-Extended'],
  [/Applebot-Extended/i, 'Applebot-Extended'],
  [/Amazonbot/i, 'Amazonbot'],
  [/Bytespider/i, 'Bytespider'],
  [/CCBot/i, 'CCBot'],
  [/Meta-ExternalAgent/i, 'Meta-ExternalAgent'],
  [/Meta-ExternalFetcher/i, 'Meta-ExternalFetcher'],
  [/FacebookBot/i, 'FacebookBot'],
  [/cohere-ai/i, 'cohere-ai'],
  [/YouBot/i, 'YouBot'],
  [/Diffbot/i, 'Diffbot'],
  [/AI2Bot/i, 'AI2Bot'],
  [/DuckAssistBot/i, 'DuckAssistBot'],
  [/MistralAI-User/i, 'MistralAI-User'],
  [/GrokBot/i, 'GrokBot'],
];

// Classic search and search-adjacent Google/Bing crawlers keep the HTML.
const SEARCH_ENGINES = [
  [/Googlebot/i, 'Googlebot'],
  [/Storebot-Google/i, 'Storebot-Google'],
  [/AdsBot-Google/i, 'AdsBot-Google'],
  [/Mediapartners-Google/i, 'Mediapartners-Google'],
  [/Google-InspectionTool/i, 'Google-InspectionTool'],
  [/GoogleOther/i, 'GoogleOther'],
  [/Bingbot/i, 'Bingbot'],
  [/BingPreview/i, 'BingPreview'],
  [/msnbot/i, 'msnbot'],
  [/AdIdxBot/i, 'AdIdxBot'],
  [/DuckDuckBot/i, 'DuckDuckBot'],
  [/Applebot(?!-Extended)/i, 'Applebot'],
  [/YandexBot/i, 'YandexBot'],
  [/Baiduspider/i, 'Baiduspider'],
  [/\bSlurp\b/i, 'Slurp'],
  [/PetalBot/i, 'PetalBot'],
  [/Qwantify/i, 'Qwantify'],
  [/SeznamBot/i, 'SeznamBot'],
  [/\bYeti\b/i, 'Yeti'],
  [/Sogou/i, 'Sogou'],
];

// Link previews and lab auditors must receive the human HTML.
const OTHER_AUTOMATED = [
  /facebookexternalhit/i,
  /Facebot/i,
  /Twitterbot/i,
  /LinkedInBot/i,
  /Slackbot/i,
  /WhatsApp/i,
  /TelegramBot/i,
  /Discordbot/i,
  /Pinterestbot/i,
  /redditbot/i,
  /Embedly/i,
  /Iframely/i,
  /Chrome-Lighthouse/i,
  /PageSpeed/i,
  /PTST/i,
  /GTmetrix/i,
  /HeadlessChrome/i,
];

const GENERIC_BOT = /bot\b|crawler|spider|\bcrawl|slurp|archiver|fetcher/i;

function classifyVisitor(userAgent) {
  const ua = String(userAgent || '');
  if (!ua.trim()) return 'bot-desconocido';
  if (AI_AGENTS.some(([pattern]) => pattern.test(ua))) return 'agente-ia';
  if (SEARCH_ENGINES.some(([pattern]) => pattern.test(ua))) return 'buscador';
  if (OTHER_AUTOMATED.some((pattern) => pattern.test(ua))) return 'bot-desconocido';
  if (GENERIC_BOT.test(ua)) return 'bot-desconocido';
  return 'humano';
}

function parseAccept(header) {
  if (!header) return [];
  return String(header).split(',').map((part) => {
    const [typePart, ...params] = part.split(';');
    const type = typePart.trim().toLowerCase();
    if (!type) return null;
    let q = 1;
    for (const param of params) {
      const match = /^\s*q\s*=\s*([0-9.]+)\s*$/i.exec(param);
      if (!match) continue;
      const value = Number(match[1]);
      q = Number.isFinite(value) ? value : 0;
    }
    return { type, q };
  }).filter(Boolean);
}

function explicitQuality(parsed, mime) {
  let quality = null;
  for (const item of parsed) {
    if (item.type === mime) quality = item.q;
  }
  return quality;
}

// Markdown only when text/markdown is explicitly acceptable and strictly
// preferred over HTML. A tie keeps HTML, so a client that lists both at the
// same quality still gets the page people see. Wildcards such as */* do not
// count as a request for markdown.
function prefersMarkdown(acceptHeader) {
  const parsed = parseAccept(acceptHeader);
  const markdown = explicitQuality(parsed, 'text/markdown');
  if (markdown === null || markdown <= 0) return false;
  const htmlQualities = ['text/html', 'application/xhtml+xml']
    .map((mime) => explicitQuality(parsed, mime))
    .filter((quality) => quality !== null && quality > 0);
  if (!htmlQualities.length) return true;
  return markdown > Math.max(...htmlQualities);
}

module.exports = {
  AI_AGENTS,
  SEARCH_ENGINES,
  classifyVisitor,
  prefersMarkdown,
  parseAccept,
};
