const TRANSLATE_URL = 'https://oneshot-free.www.deepl.com/v1/translate';
// The endpoint counts UTF-16 code units, as JavaScript string.length does.
const MAX_TEXT_LENGTH = 1500;
let lastRequestAt = -Infinity;
let cooldownUntil = 0;
let requestQueue = Promise.resolve();

const LANGUAGES = [
    'ar', 'bg', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fi', 'fr', 'hu',
    'id', 'it', 'ja', 'ko', 'lt', 'lv', 'nb', 'nl', 'pl', 'pt', 'pt-br', 'pt-pt',
    'ro', 'ru', 'sk', 'sl', 'sv', 'tr', 'uk', 'zh-Hans', 'zh-Hant',
];

const PORTUGUESE_TAGS = new Map([
    ['pt', 'pt-BR'],
    ['pt-br', 'pt-BR'],
    ['pt-pt', 'pt-PT'],
]);

function supportLanguages() {
    return ['auto', ...LANGUAGES];
}

function dlTag(language) {
    if (LANGUAGES.includes(language)) return PORTUGUESE_TAGS.get(language) ?? language;
}

function detectedSource(code, fallback) {
    if (typeof code !== 'string') return fallback;
    const normalized = code.toLowerCase();
    // DL may report only the base language. Keep Bob's regional variant if available.
    if (normalized === 'zh') return fallback === 'zh-Hant' ? 'zh-Hant' : 'zh-Hans';
    if (normalized === 'pt') return PORTUGUESE_TAGS.has(fallback) ? fallback : 'pt';
    if (normalized === 'en-us' || normalized === 'en-gb') return 'en';
    return LANGUAGES.find(language => language.toLowerCase() === normalized) ?? fallback;
}

function errorResult(type, message, addition) {
    const error = { type, message };
    if (addition && Object.keys(addition).length) error.addition = addition;
    return { error };
}

function headerValue(headers, name) {
    return Object.entries(headers ?? {}).find(([key]) => key.toLowerCase() === name)?.[1];
}

function optionMilliseconds(value, { fallback, min, max }) {
    const text = String(value ?? '').trim();
    const seconds = Number(text);
    const clamped = text && Number.isFinite(seconds) ? Math.min(max, Math.max(min, seconds)) : fallback;
    return Math.round(clamped * 1000);
}

function cooldownSeconds() {
    return Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
}

function startCooldown(headers) {
    const now = Date.now();
    const value = String(headerValue(headers, 'retry-after') ?? '').trim();
    let delay = optionMilliseconds($option.fallbackCooldownSeconds, { fallback: 30, min: 1, max: 3600 });
    if (/^\d+$/.test(value)) {
        const milliseconds = Number(value) * 1000;
        if (Number.isSafeInteger(now + milliseconds)) delay = milliseconds;
    } else if (/[a-z]{3}/i.test(value)) {
        const date = Date.parse(value);
        if (Number.isFinite(date)) delay = Math.max(0, date - now);
    }
    cooldownUntil = Math.max(cooldownUntil, now + delay);
    return cooldownSeconds();
}

function failureReason(status, code, hasTranslationResponse) {
    if ((!status || status === 400) && code === 'invalid_content_type') {
        return ['api', 'DL 拒绝了请求格式'];
    }
    switch (status) {
        case 400:
        case 422:
            return ['param', 'DL 无法处理这段原文，请检查文本和所选语言'];
        case 401:
        case 403:
            return ['network', 'DL 当前拒绝此请求'];
        case 404:
            return ['network', 'DL 翻译接口不可用'];
        case 413:
            return ['param', '原文太长，请分段翻译'];
        case 429:
        case 529:
            return ['network', 'DL 请求过于频繁'];
        case 456:
            return ['network', 'DL 已达到使用配额'];
        case 500:
        case 502:
        case 503:
        case 504:
            return ['network', 'DL 服务暂时不可用，请稍后重试'];
        default:
            if (status) return ['network', 'DL 请求失败，请稍后重试'];
            if (hasTranslationResponse) return ['api', 'DL 没有返回可显示的译文'];
            return ['network', '无法连接 DL，请检查网络后重试'];
    }
}

function parseErrorBody(data) {
    if (typeof data !== 'string') return data;
    try {
        return JSON.parse(data);
    } catch {
        return undefined;
    }
}

function requestError(response) {
    const httpStatus = response?.response?.statusCode;
    const body = parseErrorBody(response?.data);
    const rawCode = [body?.code, body?.error?.code].find(value =>
        ['number', 'string'].includes(typeof value) && /^[\w.-]{1,64}$/.test(value));
    const code = rawCode === undefined ? undefined : String(rawCode);
    const reportedStatus = [body?.status, body?.error?.status, code].find(value =>
        ['number', 'string'].includes(typeof value) && /^[45]\d{2}$/.test(value));
    const status = httpStatus && httpStatus !== 200 ? httpStatus : Number(reportedStatus) || undefined;

    // The free endpoint can return field validation errors, while the edge can nest errors.
    const fields = body?.errors && typeof body.errors === 'object' ? Object.values(body.errors).flat() : [];
    const detail = [body?.message, body?.error?.message, body?.detail, ...fields, body?.title]
        .find(value => typeof value === 'string' && value.trim());
    const addition = {};
    if (httpStatus) addition.httpStatus = httpStatus;
    if (status && status !== httpStatus) addition.status = status;
    if (code) addition.code = code;
    if (detail) addition.message = detail.trim().slice(0, 240);
    const headers = response?.response?.headers;
    const traceId = body?.traceId ?? headerValue(headers, 'x-trace-id');
    if (typeof traceId === 'string') addition.traceId = traceId;

    const [type, message] = failureReason(status, code, httpStatus === 200 && !response.error);
    const labels = [];
    if (httpStatus && httpStatus !== 200) labels.push(`HTTP ${httpStatus}`);
    if (code && code !== String(httpStatus)) labels.push(`DL ${code}`);
    if (!labels.length && status) labels.push(`DL ${status}`);
    const suffix = labels.length ? `（${labels.join('，')}）` : '';
    let retry = '';
    if (status === 429 || status === 529) {
        const seconds = startCooldown(headers);
        retry = seconds > 0 ? `请在 ${seconds} 秒后重试。` : '请稍后重试。';
    }
    return errorResult(type, `${message}${suffix}。${retry}`, addition);
}

function chunkLengthLimit() {
    const value = Number($option.maxChunkLength);
    if (!Number.isInteger(value) || value <= 0) return MAX_TEXT_LENGTH;
    return Math.min(MAX_TEXT_LENGTH, Math.max(2, value));
}

function findChunkEnd(text, start, limit) {
    let end = Math.min(start + limit, text.length);
    if (end === text.length) return { end, atSentenceBoundary: false };
    // Keep surrogate pairs intact at the length limit.
    if (/[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end])) {
        end--;
    }

    let lineBreak;
    let whitespace;
    for (let index = end; index > start; index--) {
        const character = text[index - 1];
        const decimalPoint = character === '.' && /\d/.test(text.charAt(index - 2))
            && /\d/.test(text.charAt(index));
        if (!decimalPoint && '.。!?！？'.includes(character)) {
            // Keep closing quotes and brackets with the sentence when they fit.
            while (index < end && /["'”’」』）)\]]/.test(text[index])) index++;
            return { end: index, atSentenceBoundary: true };
        }
        if (!lineBreak && (character === '\n' || character === '\r')) lineBreak = index;
        if (!whitespace && /\s/.test(character)) whitespace = index;
    }
    return { end: lineBreak ?? whitespace ?? end, atSentenceBoundary: false };
}

function splitText(text, limit) {
    if (text.length <= limit) return [{ text, separator: '' }];

    const input = text.trim();
    const chunks = [];
    for (let start = 0; start < input.length;) {
        const { end, atSentenceBoundary } = findChunkEnd(input, start, limit);
        // Save boundary whitespace for rejoining translated chunks.
        const chunk = input.slice(start, end).trimEnd();
        let next = end;
        while (next < input.length && /\s/.test(input[next])) next++;
        chunks.push({ text: chunk, separator: input.slice(start + chunk.length, next), atSentenceBoundary });
        start = next;
    }
    return chunks;
}

async function requestTranslation(text, source, target, cancelSignal) {
    const body = { text: [text], target_lang: target };
    if (source) body.source_lang = source;
    const request = {
        method: 'POST',
        url: TRANSLATE_URL,
        header: { 'Content-Type': 'application/json' },
        body,
        timeout: 12,
    };
    if (cancelSignal) request.cancelSignal = cancelSignal;

    let response;
    try {
        response = await $http.request(request);
    } catch (error) {
        return requestError(error);
    }

    const status = response?.response?.statusCode;
    if (status !== 200 || response.error) {
        return requestError(response);
    }
    const translation = response.data?.translations?.[0];
    if (typeof translation?.text !== 'string' || !translation.text.trim()) {
        return requestError(response);
    }
    return { translation };
}

function queuedTranslation(text, source, target, cancelSignal, isCancelled) {
    // Share one request queue across translations in this plugin instance.
    const pending = requestQueue.then(async () => {
        if (isCancelled()) return;
        const seconds = cooldownSeconds();
        if (seconds > 0) return errorResult('network', `DL 正在限流冷却，请在 ${seconds} 秒后重试。`);

        const interval = optionMilliseconds($option.requestIntervalSeconds, { fallback: 1, min: 0, max: 10 });
        const delay = Math.min(lastRequestAt + interval - Date.now(), interval);
        if (delay > 0) {
            await new Promise(resolve => $timer.schedule({
                interval: delay / 1000,
                repeats: false,
                handler: resolve,
            }));
        }
        if (isCancelled()) return;
        lastRequestAt = Date.now();
        return requestTranslation(text, source, target, cancelSignal);
    }).catch(requestError);
    requestQueue = pending.then(() => {}, () => {});
    return pending;
}

async function translate(query) {
    const text = query.text;
    if (typeof text !== 'string' || !text.trim()) {
        return query.onCompletion(errorResult('param', '请输入需要翻译的文本。'));
    }

    const autoSource = !query.from || query.from === 'auto';
    const from = autoSource ? query.detectFrom : query.from;
    const to = query.to && query.to !== 'auto' ? query.to : query.detectTo;
    const source = autoSource ? undefined : dlTag(from);
    // DL accepts 'en' as a source but requires a regional tag for an English target.
    const target = to === 'en' ? 'en-US' : dlTag(to);
    if (!target || (!autoSource && !source)) {
        return query.onCompletion(errorResult('unsupportedLanguage', 'DL 不支持所选语言。'));
    }

    const chunks = splitText(text, chunkLengthLimit());
    const multipart = chunks.length > 1;
    const spaceBetweenSentences = to !== 'ja' && !to.startsWith('zh-');
    const cancelSignal = query.cancelSignal;
    let cancelled = false;
    const subscription = cancelSignal?.subscribe?.(() => { cancelled = true; });
    const isCancelled = () => cancelled;
    const output = [];
    let sourceCode;

    try {
        for (const [index, chunk] of chunks.entries()) {
            if (cancelled) break;
            const response = await queuedTranslation(chunk.text, source, target, cancelSignal, isCancelled);
            if (cancelled) break;
            const { error, translation } = response;
            if (error) {
                if (multipart) error.message = `第 ${index + 1}/${chunks.length} 段翻译失败。${error.message}`;
                return query.onCompletion({ error });
            }

            sourceCode ||= translation.detected_source_language;
            const joinsSentences = spaceBetweenSentences && chunk.atSentenceBoundary;
            const separator = chunk.separator || (joinsSentences ? ' ' : '');
            output.push(multipart ? translation.text.trim() + separator : translation.text);
        }

        if (cancelled) return query.onCompletion(errorResult('network', '翻译已取消。'));
        query.onCompletion({
            result: {
                from: autoSource ? detectedSource(sourceCode, from) : from,
                to,
                content: { format: 'plain', text: output.join('') },
            },
        });
    } finally {
        subscription?.dispose();
    }
}

// Bob looks up plugin entry points on exports.
exports.supportLanguages = supportLanguages;
exports.translate = translate;
