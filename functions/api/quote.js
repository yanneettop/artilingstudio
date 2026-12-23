const REQUIRED_FIELDS = [
  'projectType',
  'projectMessage',
  'name',
  'consent',
];

const FIELD_LABELS = [
  ['projectType', 'Project type'],
  ['projectMessage', 'Project message'],
  ['location', 'Location'],
  ['dimensions', 'Dimensions'],
  ['material', 'Preferred material'],
  ['materialSituation', 'Material situation'],
  ['scope', 'Scope'],
  ['condition', 'Current condition'],
  ['dimWidth', 'Width (cm)'],
  ['dimHeight', 'Height (cm)'],
  ['dimDepth', 'Depth (cm)'],
  ['dimArea', 'Area (m2)'],
  ['dimNotes', 'Notes on the space'],
  ['sinkLength', 'Sink length (cm)'],
  ['sinkDepth', 'Sink depth (cm)'],
  ['sinkHeight', 'Sink height (cm)'],
  ['basin', 'Basin configuration'],
  ['mounting', 'Mounting'],
  ['drawers', 'Drawers'],
  ['tapPosition', 'Tap position'],
  ['finishPreference', 'Finish preference'],
  ['timeline', 'Timeline'],
  ['postcode', 'Postcode'],
  ['area', 'Area / borough'],
  ['parking', 'Parking'],
  ['floor', 'Floor level'],
  ['lift', 'Lift access'],
  ['budget', 'Budget'],
  ['name', 'Name'],
  ['email', 'Email'],
  ['phone', 'Phone or WhatsApp'],
  ['contactMethod', 'Preferred contact method'],
  ['bestTime', 'Best time to contact'],
  ['consent', 'Consent'],
];

const MAX_FILES = 6;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://artilingstudio.co.uk',
  'https://www.artilingstudio.co.uk',
];

const CORS_ALLOWED_HEADERS = 'Accept, Content-Type';
const CORS_ALLOWED_METHODS = 'POST, OPTIONS';
const SUBMISSION_FAILURE_MESSAGE = 'Sorry, we could not send your request right now. Please email info@artilingstudio.co.uk directly.';

class QuoteSubmissionError extends Error {
  constructor(code, message, status = 500, publicMessage = SUBMISSION_FAILURE_MESSAGE) {
    super(message);
    this.name = 'QuoteSubmissionError';
    this.code = code;
    this.status = status;
    this.publicMessage = publicMessage;
  }
}

const asString = (value) => (typeof value === 'string' ? value.trim() : '');

// Only known labels and paths may be included in the internal email.
const ATTRIBUTION_LANDINGS = new Set([
  "/",
  "/bespoke-bathroom-basins/",
  "/bespoke-porcelain-sinks/",
  "/contact/",
  "/large-format-tiling-london/",
  "/microcement-alternative-london/",
  "/porcelain-fabrication-london/",
  "/projects/",
  "/projects/arabescato-oak-basin/",
  "/projects/backlit-marble-double-vanity/",
  "/projects/beige-stone-floating-vanity/",
  "/projects/calacatta-gold-bespoke-bathroom/",
  "/projects/calacatta-gold-led-vanity/",
  "/projects/calacatta-line-sink/",
  "/projects/floating-mitred-porcelain-sink/",
  "/projects/framed-mirror-double-vanity/",
  "/projects/graphite-spa-bathroom/",
  "/projects/mauve-stone-statement-bathroom/",
  "/projects/onyx-feature-floating-sink/",
  "/projects/onyx-frame-porcelain-vanity/",
  "/projects/onyx-vein-floating-sink/",
  "/projects/rose-onyx-porcelain-sinks-large-format-bathroom-tiling/",
  "/projects/soft-stone-double-vanity/",
  "/projects/statuario-linear-sink/",
  "/projects/verde-marble-feature-bathroom/",
  "/projects/walnut-double-vanity-suite/",
  "/quote/",
  "/services/",
  "/studio/",
  "/tile-style-library/",
  "/trade/",
  "/wet-rooms-bathroom-tiling/"
]);
const ATTRIBUTION_SOURCES = new Set([
  "Google",
  "ChatGPT",
  "Bing",
  "Perplexity",
  "Claude",
  "Gemini",
  "Copilot",
  "DuckDuckGo",
  "Instagram",
  "Facebook",
  "TikTok",
  "Pinterest",
  "Other referral",
  "Unattributed"
]);
const collectAttribution = (formData) => {
  if (formData.get('attributionConsent') !== 'yes') return null;
  const source = formData.get('attributionSource');
  const landing = formData.get('attributionLanding');
  return {
    source: ATTRIBUTION_SOURCES.has(source) ? source : 'Unattributed',
    landing: ATTRIBUTION_LANDINGS.has(landing) ? landing : '',
  };
};

const normalizeOrigin = (origin) => {
  const value = asString(origin);
  if (!value) return '';

  try {
    return new URL(value).origin;
  } catch (error) {
    return value.replace(/\/+$/, '');
  }
};

const splitOriginList = (value) =>
  asString(value)
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

const getAllowedOrigins = (env) =>
  new Set([
    ...DEFAULT_ALLOWED_ORIGINS,
    ...splitOriginList(env.ALLOWED_ORIGIN),
    ...splitOriginList(env.ALLOWED_ORIGINS),
  ]);

const getRequestOrigin = (request) =>
  normalizeOrigin(request.headers.get('Origin'));

const getAllowedRequestOrigin = (request, env) => {
  const origin = getRequestOrigin(request);
  if (!origin) return '';
  return getAllowedOrigins(env).has(origin) ? origin : '';
};

const corsHeaders = (request, env) => {
  const allowedOrigin = getAllowedRequestOrigin(request, env);
  if (!allowedOrigin) return {};

  const requestedHeaders = asString(request.headers.get('Access-Control-Request-Headers'));

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': CORS_ALLOWED_METHODS,
    'Access-Control-Allow-Headers': requestedHeaders || CORS_ALLOWED_HEADERS,
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
};

const jsonResponse = (body, status = 200, request, env) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(request && env ? corsHeaders(request, env) : {}),
    },
  });

const escapeHtml = (value) =>
  String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));

const isFileLike = (value) =>
  value &&
  typeof value === 'object' &&
  typeof value.arrayBuffer === 'function' &&
  typeof value.name === 'string';

const sanitizeFilename = (filename) => {
  const fallback = 'upload';
  const cleaned = String(filename || fallback)
    .normalize('NFKD')
    .replace(/[^\w.\-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  return cleaned || fallback;
};

const isAllowedPhoto = (file) => {
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  return ALLOWED_IMAGE_TYPES.has(type) || (!type && /\.(heic|heif)$/.test(name));
};

const validateEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

const collectFields = (formData) => {
  const fields = {};
  FIELD_LABELS.forEach(([name]) => {
    fields[name] = asString(formData.get(name));
  });
  // Accept the short-lived field name used by the simplified form before the
  // frontend/backend contract was aligned. This keeps cached clients working.
  fields.projectMessage ||= asString(formData.get('briefDescription'));
  fields.material = fields.material.slice(0, 120);
  return fields;
};

const verifyOrigin = (request, env) => !getRequestOrigin(request) || !!getAllowedRequestOrigin(request, env);

const verifyTurnstile = async (request, env, token) => {
  if (!env.TURNSTILE_SECRET_KEY) {
    throw new QuoteSubmissionError(
      'TURNSTILE_CONFIGURATION_ERROR',
      'Turnstile secret is not configured.',
    );
  }

  const body = new URLSearchParams();
  body.set('secret', env.TURNSTILE_SECRET_KEY);
  body.set('response', token);

  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) body.set('remoteip', ip);

  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });

  if (!response.ok) {
    throw new QuoteSubmissionError(
      'TURNSTILE_SERVICE_ERROR',
      `Turnstile verification service returned HTTP ${response.status}.`,
      502,
    );
  }

  const result = await response.json();
  return !!result.success;
};

const uploadPhotos = async ({ env, photos, submissionId, submittedEmail }) => {
  if (!photos.length) return [];

  if (!env.QUOTE_UPLOADS) {
    throw new QuoteSubmissionError(
      'UPLOAD_CONFIGURATION_ERROR',
      'R2 upload binding is not configured.',
    );
  }

  const date = new Date().toISOString().slice(0, 10);
  const uploads = [];

  for (const file of photos) {
    const safeName = sanitizeFilename(file.name);
    const key = `quotes/artiling/${date}/${submissionId}/${safeName}`;

    await env.QUOTE_UPLOADS.put(key, file.stream(), {
      httpMetadata: {
        contentType: file.type || 'application/octet-stream',
      },
      customMetadata: {
        originalFilename: String(file.name || ''),
        contentType: String(file.type || ''),
        submittedEmail: submittedEmail || '',
      },
    });

    uploads.push({
      key,
      filename: file.name,
      size: file.size,
      contentType: file.type || '',
    });
  }

  return uploads;
};

const buildUploadLink = (baseUrl, key) => {
  if (!baseUrl) return '';
  const base = baseUrl.replace(/\/+$/, '');
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  return `${base}/${encodedKey}`;
};

const buildEmail = ({ fields, submissionId, uploads, publicBaseUrl, attribution }) => {
  const fieldLines = FIELD_LABELS.map(([name, label]) => {
    const value = fields[name] || '-';
    return `${label}: ${value}`;
  });

  const uploadLines = uploads.length
    ? uploads.map((upload) => {
      const link = buildUploadLink(publicBaseUrl, upload.key);
      return link
        ? `${upload.filename} (${upload.contentType || 'unknown'}, ${upload.size} bytes)\n${upload.key}\n${link}`
        : `${upload.filename} (${upload.contentType || 'unknown'}, ${upload.size} bytes)\n${upload.key}`;
    })
    : ['No photos uploaded.'];

  const text = [
    'New Quote Request - Artiling Studio',
    '',
    `Submission ID: ${submissionId}`,
    '',
    ...(attribution ? [
      'Lead attribution (consented, browser-reported):',
      'Source: ' + attribution.source,
      'Landing page: ' + (attribution.landing || 'Not available'),
      '',
    ] : []),
    'Quote details:',
    ...fieldLines,
    '',
    'Uploads:',
    ...uploadLines,
  ].join('\n');

  const htmlFields = FIELD_LABELS.map(([name, label]) => `
    <tr>
      <th align="left" style="padding:6px 12px 6px 0;vertical-align:top;">${escapeHtml(label)}</th>
      <td style="padding:6px 0;vertical-align:top;">${escapeHtml(fields[name] || '-')}</td>
    </tr>
  `).join('');

  const htmlUploads = uploads.length
    ? uploads.map((upload) => {
      const link = buildUploadLink(publicBaseUrl, upload.key);
      const label = `${upload.filename} (${upload.contentType || 'unknown'}, ${upload.size} bytes)`;
      return `
        <li>
          <strong>${escapeHtml(label)}</strong><br>
          <code>${escapeHtml(upload.key)}</code>
          ${link ? `<br><a href="${escapeHtml(link)}">${escapeHtml(link)}</a>` : ''}
        </li>
      `;
    }).join('')
    : '<li>No photos uploaded.</li>';

  const htmlAttribution = attribution
    ? '<h2>Lead attribution (consented, browser-reported)</h2><p><strong>Source:</strong> ' +
      escapeHtml(attribution.source) + '<br><strong>Landing page:</strong> ' +
      escapeHtml(attribution.landing || 'Not available') + '</p>'
    : '';
  const html = `
    <h1>New Quote Request - Artiling Studio</h1>
    <p><strong>Submission ID:</strong> ${escapeHtml(submissionId)}</p>
    ${htmlAttribution}
    <h2>Quote details</h2>
    <table cellpadding="0" cellspacing="0" border="0">${htmlFields}</table>
    <h2>Uploads</h2>
    <ul>${htmlUploads}</ul>
  `;

  return { text, html };
};

const sendEmail = async ({ env, fields, submissionId, uploads, attribution }) => {
  const fromEmail = asString(env.QUOTE_FROM_EMAIL);
  const toEmail = asString(env.QUOTE_TO_EMAIL);
  if (!env.RESEND_API_KEY || !fromEmail || !toEmail) {
    throw new QuoteSubmissionError(
      'EMAIL_CONFIGURATION_ERROR',
      'Resend email settings are not configured.',
    );
  }

  const { text, html } = buildEmail({
    fields,
    submissionId,
    uploads,
    publicBaseUrl: asString(env.R2_PUBLIC_BASE_URL),
    attribution,
  });

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: 'New Quote Request - Artiling Studio',
      text,
      html,
      reply_to: fields.email || undefined,
    }),
  });

  if (!response.ok) {
    throw new QuoteSubmissionError(
      'EMAIL_DELIVERY_FAILED',
      `Resend returned HTTP ${response.status}.`,
      502,
    );
  }
};

export async function onRequestPost({ request, env }) {
  try {
    if (!verifyOrigin(request, env)) {
      return jsonResponse({
        ok: false,
        code: 'ORIGIN_NOT_ALLOWED',
        message: 'This quote request could not be accepted from this origin.',
      }, 403, request, env);
    }

    const formData = await request.formData();
    const fields = collectFields(formData);
    const turnstileToken = asString(formData.get('cf-turnstile-response'));

    if (!turnstileToken) {
      return jsonResponse({
        ok: false,
        code: 'TURNSTILE_REQUIRED',
        message: 'Please complete the spam check and try again.',
      }, 400, request, env);
    }

    const turnstileOk = await verifyTurnstile(request, env, turnstileToken);
    if (!turnstileOk) {
      return jsonResponse({
        ok: false,
        code: 'TURNSTILE_FAILED',
        message: 'The spam check could not be verified. Please try again.',
      }, 400, request, env);
    }

    const missing = REQUIRED_FIELDS.filter((name) => !fields[name]);
    if (missing.length) {
      return jsonResponse({
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Please complete all required fields before sending your request.',
      }, 400, request, env);
    }

    if (fields.email && !validateEmail(fields.email)) {
      return jsonResponse({
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Please enter a valid email address.',
      }, 400, request, env);
    }

    if (!fields.email && !fields.phone) {
      return jsonResponse({
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Please add either an email address or a phone number.',
      }, 400, request, env);
    }

    const photos = formData.getAll('photos').filter(isFileLike);
    if (photos.length > MAX_FILES) {
      return jsonResponse({
        ok: false,
        code: 'FILE_VALIDATION_ERROR',
        message: `Please upload no more than ${MAX_FILES} photos.`,
      }, 400, request, env);
    }

    for (const photo of photos) {
      if (!isAllowedPhoto(photo)) {
        return jsonResponse({
          ok: false,
          code: 'FILE_VALIDATION_ERROR',
          message: 'Please upload JPG, PNG, WebP or HEIC images only.',
        }, 400, request, env);
      }
      if (photo.size > MAX_FILE_SIZE) {
        return jsonResponse({
          ok: false,
          code: 'FILE_VALIDATION_ERROR',
          message: 'Each uploaded image must be 10MB or smaller.',
        }, 400, request, env);
      }
    }

    const submissionId = crypto.randomUUID();
    const uploads = await uploadPhotos({
      env,
      photos,
      submissionId,
      submittedEmail: fields.email,
    });

    await sendEmail({
      env,
      fields,
      submissionId,
      uploads,
      attribution: collectAttribution(formData),
    });

    return jsonResponse({
      ok: true,
      code: 'QUOTE_SENT',
      message: 'Quote request sent successfully.',
    }, 200, request, env);
  } catch (error) {
    console.error('Quote request failed:', error.message);
    const isQuoteError = error instanceof QuoteSubmissionError;
    return jsonResponse({
      ok: false,
      code: isQuoteError ? error.code : 'SUBMISSION_FAILED',
      message: isQuoteError ? error.publicMessage : SUBMISSION_FAILURE_MESSAGE,
    }, isQuoteError ? error.status : 500, request, env);
  }
}

export async function onRequestOptions({ request, env }) {
  if (!verifyOrigin(request, env)) {
    return new Response(null, {
      status: 403,
      headers: {
        'Cache-Control': 'no-store',
        Vary: 'Origin',
      },
    });
  }

  return new Response(null, {
    status: 204,
    headers: {
      'Cache-Control': 'no-store',
      ...corsHeaders(request, env),
    },
  });
}
