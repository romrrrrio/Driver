// Usage metrics are opt-in. Only a keyed pseudonym and calendar day are stored.
const METRICS_ORIGIN = 'https://romrrrrio.github.io';
const METRICS_TTL = 90 * 86400;
const encoder = new TextEncoder();
function metricResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {status, headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': METRICS_ORIGIN,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'vary': 'Origin'
  }});
}
async function hmacKey(bytes) {
  return crypto.subtle.importKey('raw', bytes, {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
}
async function verifyMiniApp(raw, env) {
  if (typeof raw !== 'string' || raw.length > 12000 || !env.BOT_TOKEN) return null;
  const params = new URLSearchParams(raw);
  const hash = params.get('hash') || '';
  const date = Number(params.get('auth_date'));
  const now = Math.floor(Date.now()/1000);
  if (!/^[a-f0-9]{64}$/i.test(hash) || !Number.isInteger(date) || date > now+60 || now-date > 86400) return null;
  const keys = [...params.keys()].filter(k=>k!=='hash').sort();
  if (new Set(keys).size !== keys.length) return null;
  const check = keys.map(k=>k+'='+params.get(k)).join('\n');
  const secret = await crypto.subtle.sign('HMAC', await hmacKey(encoder.encode('WebAppData')), encoder.encode(env.BOT_TOKEN));
  const signature = Uint8Array.from(hash.match(/../g), x=>parseInt(x,16));
  if (!await crypto.subtle.verify('HMAC', await hmacKey(secret), signature, encoder.encode(check))) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null');
    return user && Number.isSafeInteger(user.id) && user.id > 0 ? {id:user.id} : null;
  } catch (_) { return null; }
}
async function metricPseudonym(id, env) {
  const key = await hmacKey(encoder.encode(env.BOT_TOKEN));
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode('usage-v1:'+id));
  return Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,'0')).join('');
}
function kyivDay() {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Kyiv', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date());
  const p = Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
}
function previousDay(day, n) {
  const date = new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()-n);
  return date.toISOString().slice(0,10);
}
async function isChannelOwner(id, env) {
  if (!env.CHANNEL_USERNAME) return false;
  const member = await telegram(env, 'getChatMember', {chat_id:env.CHANNEL_USERNAME,user_id:id});
  return member.status === 'creator';
}
async function metricsRequest(request, env, path) {
  if (request.headers.get('Origin') !== METRICS_ORIGIN) return metricResponse({error:'origin'},403);
  if (request.method === 'OPTIONS') return metricResponse({});
  if (request.method !== 'POST') return metricResponse({error:'method'},405);
  try {
    const raw = await request.text();
    if (raw.length > 13000) return metricResponse({error:'size'},413);
    const input = JSON.parse(raw);
    if (path === '/metrics/web-event') {
      if (!env.USAGE_METRICS || !env.BOT_TOKEN) return metricResponse({error:'storage_unavailable'},503);
      if (typeof input.installation !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.installation)) return metricResponse({error:'invalid'},400);
      const day = kyivDay();
      const key = 'w:'+day+':'+await metricPseudonym('web:'+input.installation,env);
      if (!await env.USAGE_METRICS.get(key)) await env.USAGE_METRICS.put(key,'1',{expirationTtl:METRICS_TTL});
      return metricResponse({ok:true,day});
    }
    const user = await verifyMiniApp(input.initData, env);
    if (!user) return metricResponse({error:'unauthorized'},401);
    if (!env.USAGE_METRICS) return metricResponse({error:'storage_unavailable'},503);
    if (path === '/metrics/session') {
      if (input.count !== false) {
        const day = kyivDay();
        const key = 'a:'+day+':'+await metricPseudonym(user.id,env);
        if (!await env.USAGE_METRICS.get(key)) await env.USAGE_METRICS.put(key,'1',{expirationTtl:METRICS_TTL});
      }
      let owner = false;
      try { owner = await isChannelOwner(user.id,env); } catch (_) {}
      return metricResponse({owner});
    }
    if (path === '/metrics/event') {
      const day = kyivDay();
      const key = 'a:'+day+':'+await metricPseudonym(user.id,env);
      if (!await env.USAGE_METRICS.get(key)) await env.USAGE_METRICS.put(key,'1',{expirationTtl:METRICS_TTL});
      return metricResponse({ok:true,day});
    }
    if (path !== '/metrics/admin') return metricResponse({error:'not_found'},404);
    if (!await isChannelOwner(user.id,env)) return metricResponse({error:'forbidden'},403);
    const today = kyivDay(), all = new Set(), week = new Set(), days = [];
    for (let i=0;i<30;i++) {
      const day=previousDay(today,i), users=new Set();
      let cursor;
      do {
        const page=await env.USAGE_METRICS.list({prefix:'a:'+day+':',limit:1000,...(cursor?{cursor}:{})});
        for (const key of page.keys) {
          const id=key.name.slice(('a:'+day+':').length);
          users.add(id); all.add(id); if(i<7) week.add(id);
        }
        cursor=page.list_complete?null:page.cursor;
      } while(cursor);
      days.push({day,users:users.size});
    }
    const webAll = new Set(), webWeek = new Set(), webToday = new Set();
    let webCursor;
    do {
      const page = await env.USAGE_METRICS.list({prefix:'w:',limit:1000,...(webCursor?{cursor:webCursor}:{})});
      for (const item of page.keys) {
        const [,day,id] = item.name.split(':');
        if (day < previousDay(today,29) || day > today) continue;
        webAll.add(id);
        if (day >= previousDay(today,6)) webWeek.add(id);
        if (day === today) webToday.add(id);
      }
      webCursor=page.list_complete?null:page.cursor;
    } while(webCursor);
    return metricResponse({today:days[0].users,week:week.size,month:all.size,days,web:{today:webToday.size,week:webWeek.size,month:webAll.size}});
  } catch (_) { return metricResponse({error:'unavailable'},503); }
}

const MEMBER_STATUSES = new Set(['creator', 'administrator', 'member']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/metrics/event' || url.pathname === '/metrics/admin' || url.pathname === '/metrics/web-event' || url.pathname === '/metrics/session') {
      return metricsRequest(request, env, url.pathname);
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response('ok', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }

    if (request.method !== 'POST' || !env.BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
      return new Response('not configured', { status: 503 });
    }

    if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TELEGRAM_WEBHOOK_SECRET) {
      return new Response('unauthorized', { status: 401 });
    }

    let update;
    try {
      update = await request.json();
    } catch {
      return new Response('bad request', { status: 400 });
    }

    try {
      if (update.message) await onMessage(update.message, env);
      if (update.callback_query) await onCallback(update.callback_query, env);
    } catch {
      // Do not log tokens or private message contents.
      console.error('Telegram update could not be processed.');
    }

    return new Response('ok');
  }
};

async function onMessage(message, env) {
  if (message.chat?.type === 'private' && /^\/stats(?:@\w+)?(?:\s|$)/i.test(message.text || '')) {
    try {
      if (await isChannelOwner(message.from.id, env)) {
        await sendMessage(env, message.chat.id, 'Статистика використання МаршрутКонтроль', {
          inline_keyboard: [[{text:'Відкрити адмінпанель', url:'https://t.me/MarshrutKontrolAccessBot/marshrut?startapp=stats'}]]
        });
      }
    } catch {
      await sendMessage(env, message.chat.id, 'Не вдалося відкрити статистику. Спробуйте пізніше.');
    }
    return;
  }
  if (message.chat?.type !== 'private' || !/^\/start(?:@\w+)?(?:\s|$)/i.test(message.text || '')) return;

  try {
    if (await isChannelMember(message.from.id, env)) {
      await sendAppLink(message.chat.id, env);
    } else {
      await sendSubscribePrompt(message.chat.id, env);
    }
  } catch {
    await sendMessage(env, message.chat.id, 'Зараз не вдалося перевірити підписку. Спробуйте ще раз трохи пізніше.');
  }
}

async function onCallback(query, env) {
  if (query.data !== 'check_subscription' || !query.message?.chat?.id || !query.from?.id) return;

  try {
    const subscribed = await isChannelMember(query.from.id, env);
    if (subscribed) {
      await telegram(env, 'editMessageText', {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        text: 'Підписку підтверджено. Натисніть кнопку, щоб відкрити МаршрутКонтроль.',
        reply_markup: appKeyboard(env)
      });
      await telegram(env, 'answerCallbackQuery', { callback_query_id: query.id, text: 'Підписку підтверджено.' });
      return;
    }

    await telegram(env, 'answerCallbackQuery', {
      callback_query_id: query.id,
      text: 'Підписку поки не знайдено. Підпишіться на канал і перевірте ще раз.',
      show_alert: true
    });
  } catch {
    await telegram(env, 'answerCallbackQuery', {
      callback_query_id: query.id,
      text: 'Не вдалося перевірити підписку. Спробуйте пізніше.',
      show_alert: true
    });
  }
}

async function isChannelMember(userId, env) {
  if (!env.CHANNEL_USERNAME) throw new Error('CHANNEL_USERNAME is not configured');
  const member = await telegram(env, 'getChatMember', {
    chat_id: env.CHANNEL_USERNAME,
    user_id: userId
  });
  return MEMBER_STATUSES.has(member.status) || (member.status === 'restricted' && member.is_member === true);
}

async function sendSubscribePrompt(chatId, env) {
  if (!env.CHANNEL_URL) throw new Error('CHANNEL_URL is not configured');
  await sendMessage(env, chatId, 'Щоб отримати посилання на застосунок, підпишіться на канал, а потім натисніть «Перевірити підписку».', {
    inline_keyboard: [
      [{ text: 'Підписатися на канал', url: env.CHANNEL_URL }],
      [{ text: 'Перевірити підписку', callback_data: 'check_subscription' }]
    ]
  });
}

async function sendAppLink(chatId, env) {
  if (!env.APP_URL) throw new Error('APP_URL is not configured');
  await sendMessage(env, chatId, 'Підписку підтверджено. Ось посилання на МаршрутКонтроль:', appKeyboard(env));
}

function appKeyboard(env) {
  return { inline_keyboard: [
    [{ text: 'Вебверсія', url: 'https://romrrrrio.github.io/Driver/' }],
    [{ text: 'Telegram', url: 'https://t.me/MarshrutKontrolAccessBot/marshrut' }]
  ] };
}

async function sendMessage(env, chatId, text, replyMarkup) {
  const params = { chat_id: chatId, text };
  if (replyMarkup) params.reply_markup = replyMarkup;
  return telegram(env, 'sendMessage', params);
}

async function telegram(env, method, params) {
  const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(`Telegram API ${method} failed`);
  return result.result;
}
