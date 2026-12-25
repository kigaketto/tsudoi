// 📌 きがけっと つどい（Kigaketto Tsudoi）の純粋ロジック（ブラウザと Node の両方で使う）
(function (global) {
  'use strict';

  // 🔐 Discord 権限ビットの一覧（ビット位置は Discord 公式の権限フラグに対応）
  const PERMISSIONS = [
    { key: 'administrator', label: '管理者', bit: 3 },
    { key: 'manageGuild', label: 'サーバー管理', bit: 5 },
    { key: 'manageRoles', label: 'ロールの管理', bit: 28 },
    { key: 'manageChannels', label: 'チャンネルの管理', bit: 4 },
    { key: 'kickMembers', label: 'メンバーをキック', bit: 1 },
    { key: 'banMembers', label: 'メンバーをBAN', bit: 2 },
    { key: 'viewChannel', label: 'チャンネルを見る', bit: 10 },
    { key: 'sendMessages', label: 'メッセージを送信', bit: 11 },
    { key: 'manageMessages', label: 'メッセージの管理', bit: 13 },
    { key: 'embedLinks', label: '埋め込みリンク', bit: 14 },
    { key: 'attachFiles', label: 'ファイルを添付', bit: 15 },
    { key: 'mentionEveryone', label: '@everyone へメンション', bit: 17 },
    { key: 'addReactions', label: 'リアクションを追加', bit: 6 },
    { key: 'connect', label: 'ボイスチャンネルに接続', bit: 20 },
    { key: 'speak', label: 'ボイスで発言', bit: 21 },
    { key: 'muteMembers', label: 'メンバーをミュート', bit: 22 },
  ];

  // 🔐 権限キーからビット位置を引くための対応表
  const PERMISSION_BY_KEY = Object.fromEntries(PERMISSIONS.map((p) => [p.key, p]));

  // 💡 権限キーの配列をビットフィールド文字列へ変換する
  function permissionKeysToBitfield(keys) {
    let bits = 0n;
    for (const key of keys || []) {
      const perm = PERMISSION_BY_KEY[key];
      if (perm) bits |= 1n << BigInt(perm.bit);
    }
    return bits.toString();
  }

  // 💡 ビットフィールド文字列を権限キーの配列へ変換する
  function bitfieldToPermissionKeys(bitfield) {
    let bits;
    try {
      bits = BigInt(String(bitfield || '0').trim() || '0');
    } catch {
      return [];
    }
    return PERMISSIONS.filter((p) => (bits & (1n << BigInt(p.bit))) !== 0n).map((p) => p.key);
  }

  // 🔐 ロール権限とチャンネル上書きから実効権限を計算する
  function computeEffectivePermissions(options) {
    const opts = options || {};
    const baseKeys = new Set(opts.baseKeys || []);
    // 💡 ビットフィールド入力も受け付ける
    if (opts.bitfield !== undefined && opts.bitfield !== null && String(opts.bitfield).trim() !== '') {
      for (const key of bitfieldToPermissionKeys(opts.bitfield)) baseKeys.add(key);
    }
    const overwrites = opts.overwrites || {};
    const isOwner = Boolean(opts.isOwner);
    const isAdmin = isOwner || baseKeys.has('administrator');

    const result = {};
    for (const perm of PERMISSIONS) {
      let allowed = baseKeys.has(perm.key);
      // 💡 管理者とサーバー所有者はチャンネル上書きを迂回する
      if (isAdmin) {
        allowed = true;
      } else if (overwrites[perm.key] === 'allow') {
        allowed = true;
      } else if (overwrites[perm.key] === 'deny') {
        allowed = false;
      }
      result[perm.key] = allowed;
    }
    // 💡 チャンネルが見えない場合は送信系も実質使えないことを別枠で示す
    const canView = result.viewChannel;
    const summary = {
      canView,
      canSend: canView && result.sendMessages,
      canManage: result.administrator || result.manageGuild || result.manageChannels || result.manageRoles,
      canModerate: result.kickMembers || result.banMembers || result.manageMessages || result.muteMembers,
      isAdmin,
    };
    return { permissions: result, summary, bitfield: permissionKeysToBitfield([...baseKeys]) };
  }

  // 🕐 Discord 時刻タグの形式一覧
  const TIMESTAMP_FORMATS = [
    { format: 't', label: '短い時刻' },
    { format: 'T', label: '長い時刻' },
    { format: 'd', label: '短い日付' },
    { format: 'D', label: '長い日付' },
    { format: 'f', label: '短い日時' },
    { format: 'F', label: '長い日時（曜日付き）' },
    { format: 'R', label: '相対時間' },
  ];

  // 🕐 日時から Discord 時刻タグ全形式を生成する
  function generateDiscordTimestampTags(dateInput) {
    const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(date.getTime())) throw new Error('日時が正しくありません');
    const unix = Math.floor(date.getTime() / 1000);
    return TIMESTAMP_FORMATS.map(({ format, label }) => ({
      format,
      label,
      unix,
      tag: `<t:${unix}:${format}>`,
      preview: previewTimestamp(date, format),
    }));
  }

  // 🕐 時刻タグの見え方を日本語ロケールで近似表示する
  function previewTimestamp(date, format) {
    const fmt = (options) => new Intl.DateTimeFormat('ja-JP', options).format(date);
    switch (format) {
      case 't': return fmt({ hour: '2-digit', minute: '2-digit' });
      case 'T': return fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' });
      case 'd': return fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });
      case 'D': return fmt({ year: 'numeric', month: 'long', day: 'numeric' });
      case 'f': return fmt({ year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      case 'F': return fmt({ year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit' });
      case 'R': return relativePreview(date);
      default: return '';
    }
  }

  // 🕐 相対時間表示の近似文を作る
  function relativePreview(date, now) {
    const diffSec = Math.round((date.getTime() - (now ? now.getTime() : Date.now())) / 1000);
    const abs = Math.abs(diffSec);
    const units = [
      [86400 * 365, '年'],
      [86400 * 30, 'か月'],
      [86400, '日'],
      [3600, '時間'],
      [60, '分'],
      [1, '秒'],
    ];
    for (const [sec, unit] of units) {
      if (abs >= sec) {
        const value = Math.floor(abs / sec);
        return diffSec >= 0 ? `${value}${unit}後` : `${value}${unit}前`;
      }
    }
    return '今';
  }

  // 🎨 16進カラーを RGB へ変換する
  function hexToRgb(hex) {
    const normalized = normalizeHex(hex);
    if (!normalized) return null;
    const value = parseInt(normalized.slice(1), 16);
    return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
  }

  // 🎨 カラー表記を #rrggbb へそろえる
  function normalizeHex(hex) {
    if (typeof hex !== 'string') return null;
    let text = hex.trim().toLowerCase();
    if (!text.startsWith('#')) text = `#${text}`;
    if (/^#[0-9a-f]{3}$/.test(text)) {
      text = `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`;
    }
    return /^#[0-9a-f]{6}$/.test(text) ? text : null;
  }

  // 🎨 RGB を16進カラーへ変換する
  function rgbToHex(r, g, b) {
    const part = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${part(r)}${part(g)}${part(b)}`;
  }

  // 🎨 WCAG の相対輝度を計算する
  function relativeLuminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) throw new Error('カラー表記が正しくありません');
    const channel = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
  }

  // 🎨 2色のコントラスト比を計算する
  function contrastRatio(hexA, hexB) {
    const lumA = relativeLuminance(hexA);
    const lumB = relativeLuminance(hexB);
    const lighter = Math.max(lumA, lumB);
    const darker = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
  }

  // 🎨 コントラスト比を WCAG 等級の文言へ変換する
  function contrastGrade(ratio) {
    if (ratio >= 7) return 'AAA（とても読みやすい）';
    if (ratio >= 4.5) return 'AA（通常文字で合格）';
    if (ratio >= 3) return 'AA大文字のみ（名前表示は要注意）';
    return '不合格（読みにくい）';
  }

  // 🎨 背景に対して目標比を満たすよう色を黒方向・白方向へ寄せた代替色を作る
  function suggestColorForBackground(hex, backgroundHex, targetRatio) {
    const target = targetRatio || 4.5;
    const normalized = normalizeHex(hex);
    if (!normalized) return null;
    if (contrastRatio(normalized, backgroundHex) >= target) return normalized;
    const rgb = hexToRgb(normalized);
    // 💡 背景が明るい場合は暗く、暗い場合は明るく寄せる
    const darken = relativeLuminance(backgroundHex) > 0.18;
    for (let step = 1; step <= 100; step += 1) {
      const t = step / 100;
      const candidate = darken
        ? rgbToHex(rgb.r * (1 - t), rgb.g * (1 - t), rgb.b * (1 - t))
        : rgbToHex(rgb.r + (255 - rgb.r) * t, rgb.g + (255 - rgb.g) * t, rgb.b + (255 - rgb.b) * t);
      if (contrastRatio(candidate, backgroundHex) >= target) return candidate;
    }
    return darken ? '#000000' : '#ffffff';
  }

  // 🎨 ロール色を Discord のライト・ダーク背景で評価する
  function evaluateRoleColor(hex) {
    const normalized = normalizeHex(hex);
    if (!normalized) throw new Error('カラー表記が正しくありません（例: #5865f2）');
    const backgrounds = [
      { key: 'light', label: 'ライト背景', background: '#ffffff' },
      { key: 'dark', label: 'ダーク背景', background: '#313338' },
      { key: 'darker', label: 'サイドバー背景', background: '#2b2d31' },
    ];
    return {
      color: normalized,
      results: backgrounds.map((bg) => {
        const ratio = contrastRatio(normalized, bg.background);
        return {
          ...bg,
          ratio: Math.round(ratio * 100) / 100,
          grade: contrastGrade(ratio),
          passesAA: ratio >= 4.5,
          suggestion: suggestColorForBackground(normalized, bg.background, 4.5),
        };
      }),
    };
  }

  // 🧩 Embed 入力を検証・正規化し、警告一覧も返す
  function normalizeEmbed(input) {
    let data = input;
    if (typeof input === 'string') {
      const text = input.trim();
      if (!text) return { embed: {}, warnings: [] };
      try {
        data = JSON.parse(text);
      } catch (error) {
        return { embed: {}, warnings: [`JSON の解析に失敗しました: ${error.message}`] };
      }
    }
    // 💡 Webhook 形式 { embeds: [...] } の場合は先頭を取り出す
    if (data && Array.isArray(data.embeds) && data.embeds.length > 0) data = data.embeds[0];
    if (!data || typeof data !== 'object') return { embed: {}, warnings: ['Embed はオブジェクトである必要があります'] };

    const warnings = [];
    const embed = {};
    const textField = (key, limit) => {
      if (data[key] === undefined || data[key] === null || data[key] === '') return;
      const value = String(data[key]);
      if (value.length > limit) warnings.push(`${key} が ${limit} 文字を超えています（${value.length} 文字）`);
      embed[key] = value;
    };
    textField('title', 256);
    textField('description', 4096);
    textField('url', 2048);
    if (data.color !== undefined && data.color !== null && data.color !== '') {
      const hex = typeof data.color === 'number'
        ? rgbToHex((data.color >> 16) & 255, (data.color >> 8) & 255, data.color & 255)
        : normalizeHex(String(data.color));
      if (hex) embed.color = hex;
      else warnings.push('color の表記が正しくありません');
    }
    if (data.author && data.author.name) {
      embed.author = { name: String(data.author.name).slice(0, 256), icon_url: data.author.icon_url || '' };
    }
    if (data.footer && data.footer.text) {
      embed.footer = { text: String(data.footer.text).slice(0, 2048), icon_url: data.footer.icon_url || '' };
    }
    if (data.thumbnail && data.thumbnail.url) embed.thumbnail = { url: String(data.thumbnail.url) };
    if (data.image && data.image.url) embed.image = { url: String(data.image.url) };
    if (Array.isArray(data.fields)) {
      if (data.fields.length > 25) warnings.push(`fields が25件を超えています（${data.fields.length} 件）`);
      embed.fields = data.fields.slice(0, 25).map((field) => ({
        name: String(field.name || '').slice(0, 256),
        value: String(field.value || '').slice(0, 1024),
        inline: Boolean(field.inline),
      })).filter((field) => field.name || field.value);
    }
    if (data.timestamp) embed.timestamp = String(data.timestamp);
    return { embed, warnings };
  }

  // 😀 絵文字・スタンプ棚卸しデータを JSON / CSV から読み取る
  function parseEmojiInventory(text) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    let rows;
    if (raw.startsWith('[') || raw.startsWith('{')) {
      const parsed = JSON.parse(raw);
      rows = Array.isArray(parsed) ? parsed : (parsed.emojis || parsed.items || []);
      return rows.map((row) => normalizeInventoryRow(row)).filter(Boolean);
    }
    // 💡 CSV は1行目がヘッダー（name,count など）でも、ヘッダーなしでも読めるようにする
    const lines = raw.split(/\r?\n/).filter((line) => line.trim() !== '');
    const first = splitCsvLine(lines[0]).map((cell) => cell.trim().toLowerCase());
    const hasHeader = first.some((cell) => ['name', '名前', 'count', '使用回数', 'uses', 'type', '種別'].includes(cell));
    const nameIndex = hasHeader ? Math.max(0, first.findIndex((c) => ['name', '名前'].includes(c))) : 0;
    const countIndex = hasHeader ? first.findIndex((c) => ['count', '使用回数', 'uses'].includes(c)) : 1;
    const typeIndex = hasHeader ? first.findIndex((c) => ['type', '種別'].includes(c)) : 2;
    const bodyLines = hasHeader ? lines.slice(1) : lines;
    return bodyLines.map((line) => {
      const cells = splitCsvLine(line);
      return normalizeInventoryRow({
        name: cells[nameIndex],
        count: countIndex >= 0 ? cells[countIndex] : 0,
        type: typeIndex >= 0 ? cells[typeIndex] : '',
      });
    }).filter(Boolean);
  }

  // 😀 棚卸し1行を共通形式へそろえる
  function normalizeInventoryRow(row) {
    if (!row || typeof row !== 'object') return null;
    const name = String(row.name || row.名前 || '').trim();
    if (!name) return null;
    const countValue = row.count !== undefined ? row.count : (row.uses !== undefined ? row.uses : row.使用回数);
    const count = Number.parseInt(String(countValue || '0').replace(/[^0-9-]/g, ''), 10);
    return {
      name,
      count: Number.isNaN(count) ? 0 : Math.max(0, count),
      type: String(row.type || row.種別 || '絵文字').trim() || '絵文字',
    };
  }

  // 💡 簡易 CSV 行分割（ダブルクォート内のカンマに対応）
  function splitCsvLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { current += '"'; i += 1; } else { inQuotes = !inQuotes; }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  }

  // 😀 棚卸し結果を未使用・低使用・よく使うへ分類する
  function analyzeEmojiInventory(items, lowThreshold) {
    const threshold = lowThreshold === undefined ? 5 : Number(lowThreshold);
    const sorted = [...(items || [])].sort((a, b) => a.count - b.count || a.name.localeCompare(b.name, 'ja'));
    const unused = sorted.filter((item) => item.count === 0);
    const low = sorted.filter((item) => item.count > 0 && item.count <= threshold);
    const active = sorted.filter((item) => item.count > threshold);
    const totalUses = sorted.reduce((sum, item) => sum + item.count, 0);
    return { sorted, unused, low, active, total: sorted.length, totalUses, threshold };
  }

  // 📣 テンプレート内の {date} などの変数を置換する
  function applyTemplateVariables(template, variables) {
    const vars = variables || {};
    const now = vars.now instanceof Date ? vars.now : new Date();
    const defaults = {
      date: new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(now),
      time: new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit' }).format(now),
      datetime: new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }).format(now),
    };
    return String(template || '').replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
      if (vars[key] !== undefined) return String(vars[key]);
      if (defaults[key] !== undefined) return defaults[key];
      return match;
    });
  }

  // 📣 Webhook 送信ペイロードを組み立てて検証する
  function buildWebhookPayload(options) {
    const opts = options || {};
    const warnings = [];
    const payload = {};
    const content = applyTemplateVariables(opts.content || '', opts.variables).trim();
    if (content) {
      if (content.length > 2000) warnings.push(`本文が2000文字を超えています（${content.length} 文字）`);
      payload.content = content;
    }
    if (opts.username) payload.username = String(opts.username).slice(0, 80);
    if (opts.avatarUrl) payload.avatar_url = String(opts.avatarUrl);
    if (opts.embed && (opts.embed.title || opts.embed.description || (opts.embed.fields && opts.embed.fields.length))) {
      const { embed, warnings: embedWarnings } = normalizeEmbed(opts.embed);
      warnings.push(...embedWarnings);
      const apiEmbed = { ...embed };
      if (apiEmbed.color) apiEmbed.color = parseInt(apiEmbed.color.slice(1), 16);
      payload.embeds = [apiEmbed];
    }
    if (!payload.content && !payload.embeds) warnings.push('本文か Embed のどちらかが必要です');
    return { payload, warnings };
  }

  // 📣 Webhook URL らしい形かどうかを大まかに判定する
  function isLikelyWebhookUrl(url) {
    return /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+/.test(String(url || '').trim());
  }

  // 📦 Webhookテンプレート書き出しファイルの形式名と版
  const WEBHOOK_TEMPLATE_EXPORT_FORMAT = 'kigaketto-tsudoi:webhook-templates';
  const WEBHOOK_TEMPLATE_EXPORT_VERSION = 1;
  // 📦 テンプレートとして保持する項目（Webhook URLは含めない）
  const WEBHOOK_TEMPLATE_FIELDS = ['username', 'avatarUrl', 'content', 'server', 'embedTitle', 'embedDesc'];
  // 🔐 書き出し・読み込みで必ず除く秘密情報の項目名
  const WEBHOOK_SECRET_KEYS = new Set([
    'webhookurl', 'webhook_url', 'webhook', 'url', 'token', 'webhooktoken', 'webhook_token',
  ]);
  // 🔐 オブジェクトの原型を汚染しうるため使えないテンプレート名
  const WEBHOOK_TEMPLATE_FORBIDDEN_NAMES = new Set(['__proto__', 'constructor', 'prototype']);
  // 📦 読み込みを受け付ける上限（壊れた巨大ファイルで固まらないため）
  const WEBHOOK_TEMPLATE_IMPORT_MAX_CHARS = 2000000;
  const WEBHOOK_TEMPLATE_IMPORT_MAX_COUNT = 1000;
  const WEBHOOK_TEMPLATE_NAME_MAX_CHARS = 200;
  const WEBHOOK_TEMPLATE_FIELD_MAX_CHARS = 10000;

  // 💡 値が素のオブジェクトかどうかを判定する
  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  // 🔐 文字列中のWebhook URLらしい部分を取り除く
  function stripWebhookUrls(text) {
    return String(text).replace(
      /https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+/g,
      '',
    );
  }

  // 📦 テンプレート名を検査して前後の空白を取り除く
  function normalizeWebhookTemplateName(name) {
    if (typeof name !== 'string' || name.trim() === '') {
      throw new Error('テンプレート名が空の項目があります。名前を入れてから、もう一度試してください。');
    }
    const normalized = name.trim();
    if (normalized.length > WEBHOOK_TEMPLATE_NAME_MAX_CHARS) {
      throw new Error(`テンプレート名が長すぎます（${WEBHOOK_TEMPLATE_NAME_MAX_CHARS}文字まで）。名前を短くしてから、もう一度試してください。`);
    }
    if (WEBHOOK_TEMPLATE_FORBIDDEN_NAMES.has(normalized)) {
      throw new Error(`テンプレート名「${normalized}」は使えません。別の名前に変えてから、もう一度試してください。`);
    }
    return normalized;
  }

  // 📦 テンプレート1件を保持項目だけへそろえ、Webhook URLを除く
  function normalizeWebhookTemplate(name, raw, warnings) {
    if (!isPlainObject(raw)) {
      throw new Error(`テンプレート「${name}」の中身がオブジェクトではありません。書き出したJSONファイルを編集せず、そのまま選んでください。`);
    }
    const keys = Object.keys(raw);
    const knownKeys = keys.filter((key) => WEBHOOK_TEMPLATE_FIELDS.includes(key));
    if (keys.length > 0 && knownKeys.length === 0
      && !keys.some((key) => WEBHOOK_SECRET_KEYS.has(key.toLowerCase()))) {
      throw new Error(`テンプレート「${name}」に使える項目がありません。書き出したJSONファイルを編集せず、そのまま選んでください。`);
    }
    for (const key of keys) {
      if (WEBHOOK_TEMPLATE_FIELDS.includes(key)) continue;
      if (WEBHOOK_SECRET_KEYS.has(key.toLowerCase())) {
        if (warnings) warnings.push(`「${name}」の ${key} は秘密情報のため取り込みませんでした。`);
      } else if (warnings) {
        warnings.push(`「${name}」の ${key} は知らない項目のため取り込みませんでした。`);
      }
    }
    const template = {};
    for (const field of WEBHOOK_TEMPLATE_FIELDS) {
      const value = raw[field];
      if (value === undefined || value === null) {
        template[field] = '';
        continue;
      }
      if (typeof value !== 'string') {
        throw new Error(`テンプレート「${name}」の ${field} は文字列である必要があります。書き出したJSONファイルを編集せず、そのまま選んでください。`);
      }
      if (value.length > WEBHOOK_TEMPLATE_FIELD_MAX_CHARS) {
        throw new Error(`テンプレート「${name}」の ${field} が長すぎます（${WEBHOOK_TEMPLATE_FIELD_MAX_CHARS}文字まで）。内容を短くしてから、もう一度試してください。`);
      }
      const stripped = stripWebhookUrls(value);
      if (stripped !== value && warnings) {
        warnings.push(`「${name}」の ${field} に含まれていたWebhook URLは取り込みませんでした。`);
      }
      template[field] = stripped;
    }
    return template;
  }

  // 📦 テンプレート一覧（名前→中身）を検査してそろえる
  function normalizeWebhookTemplates(templates, warnings) {
    if (!isPlainObject(templates)) {
      throw new Error('テンプレート一覧の形式が想定と違います。書き出したJSONファイルを編集せず、そのまま選んでください。');
    }
    const normalized = {};
    for (const [rawName, raw] of Object.entries(templates)) {
      const name = normalizeWebhookTemplateName(rawName);
      if (Object.prototype.hasOwnProperty.call(normalized, name)) {
        throw new Error(`テンプレート名「${name}」が重複しています。ファイル内の名前を分けてから、もう一度読み込んでください。`);
      }
      normalized[name] = normalizeWebhookTemplate(name, raw, warnings);
    }
    return normalized;
  }

  // 📦 テンプレート一覧を書き出し用JSON文字列へ変換する（Webhook URLは含めない）
  function exportWebhookTemplates(templates, exportedAt) {
    const normalized = normalizeWebhookTemplates(templates);
    const names = Object.keys(normalized).sort((a, b) => a.localeCompare(b, 'ja'));
    if (names.length === 0) {
      throw new Error('書き出すテンプレートがありません。先にテンプレートを保存してください。');
    }
    let exportedAtText;
    if (exportedAt instanceof Date) exportedAtText = exportedAt.toISOString();
    else if (typeof exportedAt === 'string' && exportedAt !== '') exportedAtText = exportedAt;
    else exportedAtText = new Date().toISOString();
    return `${JSON.stringify({
      format: WEBHOOK_TEMPLATE_EXPORT_FORMAT,
      version: WEBHOOK_TEMPLATE_EXPORT_VERSION,
      exportedAt: exportedAtText,
      templates: names.map((name) => ({ name, ...normalized[name] })),
    }, null, 2)}\n`;
  }

  // 📦 読み込んだJSON文字列を検査してテンプレート一覧へ変換する
  function parseWebhookTemplateImport(text) {
    if (typeof text !== 'string' || text.trim() === '') {
      throw new Error('ファイルの中身が空です。書き出したJSONファイルを選び直してください。');
    }
    if (text.length > WEBHOOK_TEMPLATE_IMPORT_MAX_CHARS) {
      throw new Error('ファイルが大きすぎます。テンプレートの書き出しファイルかどうかを確認してください。');
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      throw new Error(`JSONとして読めませんでした（${error.message}）。書き出したファイルを編集せず、そのまま選んでください。壊れている場合は、書き出し直したファイルを使ってください。`);
    }
    const warnings = [];
    let entries;
    if (Array.isArray(data)) {
      // 💡 テンプレート配列だけの形も受け付ける
      entries = data;
    } else if (isPlainObject(data) && ('templates' in data || 'format' in data)) {
      if ('format' in data && data.format !== WEBHOOK_TEMPLATE_EXPORT_FORMAT) {
        throw new Error('このファイルはWebhookテンプレートの書き出しファイルではありません。書き出したJSONファイルを選び直してください。');
      }
      if ('version' in data
        && (typeof data.version !== 'number' || data.version < 1
          || data.version > WEBHOOK_TEMPLATE_EXPORT_VERSION)) {
        throw new Error('このファイルの形式の版に対応していません。新しい版の道具で読み込むか、書き出し直してください。');
      }
      if (Array.isArray(data.templates)) entries = data.templates;
      else if (isPlainObject(data.templates)) {
        entries = Object.entries(data.templates).map(([name, raw]) => (
          isPlainObject(raw) ? { name, ...raw } : { name, value: raw }
        ));
      } else {
        throw new Error('テンプレート一覧が見つかりません。書き出したJSONファイルを編集せず、そのまま選んでください。');
      }
    } else if (isPlainObject(data)) {
      // 💡 名前→中身の対応表だけの形（localStorageの中身など）も受け付ける
      entries = Object.entries(data).map(([name, raw]) => (
        isPlainObject(raw) ? { name, ...raw } : { name, value: raw }
      ));
    } else {
      throw new Error('想定と違う形式です。書き出したJSONファイルを編集せず、そのまま選んでください。');
    }
    if (entries.length === 0) {
      throw new Error('テンプレートが0件です。書き出したJSONファイルを選び直してください。');
    }
    if (entries.length > WEBHOOK_TEMPLATE_IMPORT_MAX_COUNT) {
      throw new Error(`テンプレートが多すぎます（${WEBHOOK_TEMPLATE_IMPORT_MAX_COUNT}件まで）。ファイルを分けて読み込んでください。`);
    }
    const templates = {};
    for (const entry of entries) {
      if (!isPlainObject(entry)) {
        throw new Error('テンプレートの項目がオブジェクトではありません。書き出したJSONファイルを編集せず、そのまま選んでください。');
      }
      const name = normalizeWebhookTemplateName(entry.name);
      if (Object.prototype.hasOwnProperty.call(templates, name)) {
        throw new Error(`テンプレート名「${name}」がファイル内で重複しています。名前を分けてから、もう一度読み込んでください。`);
      }
      const { name: _ignoredName, ...raw } = entry;
      templates[name] = normalizeWebhookTemplate(name, raw, warnings);
    }
    return { templates, count: Object.keys(templates).length, names: Object.keys(templates), warnings };
  }

  // 📦 読み込み前に件数と同名競合を数える
  function planWebhookTemplateImport(existingTemplates, importedTemplates) {
    const existing = normalizeWebhookTemplates(existingTemplates || {});
    const imported = normalizeWebhookTemplates(importedTemplates || {});
    const names = Object.keys(imported);
    const conflicts = names.filter((name) => Object.prototype.hasOwnProperty.call(existing, name));
    const newNames = names.filter((name) => !Object.prototype.hasOwnProperty.call(existing, name));
    return { count: names.length, names, conflicts, newNames };
  }

  // 📦 読み込んだテンプレートを既存へ取り込む（上書き・別名保存・読み飛ばし）
  function mergeWebhookTemplates(existingTemplates, importedTemplates, strategy) {
    const mode = strategy === undefined ? 'rename' : strategy;
    if (!['overwrite', 'rename', 'skip'].includes(mode)) {
      throw new Error('競合時の扱いが想定と違います。上書きか別名保存を選んでください。');
    }
    const templates = normalizeWebhookTemplates(existingTemplates || {});
    const imported = normalizeWebhookTemplates(importedTemplates || {});
    const added = [];
    const overwritten = [];
    const renamed = [];
    const skipped = [];
    for (const [name, template] of Object.entries(imported)) {
      if (!Object.prototype.hasOwnProperty.call(templates, name)) {
        templates[name] = template;
        added.push(name);
      } else if (mode === 'overwrite') {
        templates[name] = template;
        overwritten.push(name);
      } else if (mode === 'skip') {
        skipped.push(name);
      } else {
        let candidate = `${name}（読み込み）`;
        let suffix = 2;
        while (Object.prototype.hasOwnProperty.call(templates, candidate)) {
          candidate = `${name}（読み込み${suffix}）`;
          suffix += 1;
        }
        templates[candidate] = template;
        renamed.push({ from: name, to: candidate });
      }
    }
    return { templates, added, overwritten, renamed, skipped };
  }

  // 🎙️ ミュート表示状態を切り替える
  function nextMuteState(current) {
    return current === 'muted' ? 'live' : 'muted';
  }

  // 💡 HTML へ埋め込む文字列をエスケープする
  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 🖥️ 配信オーバーレイ用の単体 HTML を生成する
  function generateOverlayHtml(options) {
    const opts = options || {};
    const type = ['clock', 'break', 'countdown'].includes(opts.type) ? opts.type : 'clock';
    const title = escapeHtml(opts.title || (type === 'clock' ? '現在時刻' : type === 'break' ? '休憩中' : '開始まで'));
    const color = normalizeHex(opts.color || '#ffffff') || '#ffffff';
    const background = normalizeHex(opts.background || '#111827') || '#111827';
    const durationMinutes = Math.max(1, Number(opts.durationMinutes) || 5);
    const targetTime = escapeHtml(opts.targetTime || '');
    const fontSize = Math.max(24, Math.min(200, Number(opts.fontSize) || 96));
    const script = [
      "const type = '" + type + "';",
      'const durationMs = ' + durationMinutes * 60 * 1000 + ';',
      "const targetTime = '" + targetTime.replace(/'/g, '') + "';",
      'const startedAt = Date.now();',
      'function pad(n) { return String(n).padStart(2, "0"); }',
      'function render() {',
      '  const now = new Date();',
      '  let text = "";',
      '  if (type === "clock") {',
      '    text = pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());',
      '  } else if (type === "break") {',
      '    const left = Math.max(0, durationMs - (Date.now() - startedAt));',
      '    text = pad(Math.floor(left / 60000)) + ":" + pad(Math.floor(left / 1000) % 60);',
      '  } else {',
      '    const target = targetTime ? new Date(targetTime).getTime() : startedAt + durationMs;',
      '    const left = Math.max(0, target - Date.now());',
      '    const h = Math.floor(left / 3600000);',
      '    text = (h > 0 ? h + ":" : "") + pad(Math.floor(left / 60000) % 60) + ":" + pad(Math.floor(left / 1000) % 60);',
      '  }',
      '  document.getElementById("value").textContent = text;',
      '}',
      'render(); setInterval(render, 250);',
    ].join('\n');
    return '<!DOCTYPE html>\n<html lang="ja">\n<head>\n<meta charset="utf-8">\n'
      + '<title>' + title + '</title>\n<style>\n'
      + 'body { margin: 0; background: ' + background + '; color: ' + color + '; font-family: sans-serif; '
      + 'display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; }\n'
      + '#title { font-size: 32px; opacity: 0.85; }\n'
      + '#value { font-size: ' + fontSize + 'px; font-weight: 700; font-variant-numeric: tabular-nums; }\n'
      + '</style>\n</head>\n<body>\n<div id="title">' + title + '</div>\n<div id="value">--:--</div>\n'
      + '<script>\n' + script + '\n</' + 'script>\n</body>\n</html>\n';
  }

  // ✍️ 表記ゆれ候補の辞書（漢字の開き・送り仮名の代表例）
  const NOTATION_DICTIONARY = [
    { pattern: '出来る', suggestion: 'できる', category: '漢字の開き', message: '補助動詞・可能の「できる」はひらがなが一般的です' },
    { pattern: '出来ます', suggestion: 'できます', category: '漢字の開き', message: '「できます」はひらがなが一般的です' },
    { pattern: '下さい', suggestion: 'ください', category: '漢字の開き', message: '依頼の「ください」はひらがなが一般的です' },
    { pattern: '頂く', suggestion: 'いただく', category: '漢字の開き', message: '補助動詞の「いただく」はひらがなが一般的です' },
    { pattern: '有難う', suggestion: 'ありがとう', category: '漢字の開き', message: '「ありがとう」はひらがなが一般的です' },
    { pattern: '凄い', suggestion: 'すごい', category: '漢字の開き', message: '「すごい」はひらがなが一般的です' },
    { pattern: '沢山', suggestion: 'たくさん', category: '漢字の開き', message: '「たくさん」はひらがなが一般的です' },
    { pattern: '殆ど', suggestion: 'ほとんど', category: '漢字の開き', message: '「ほとんど」はひらがなが一般的です' },
    { pattern: '様々', suggestion: 'さまざま', category: '漢字の開き', message: '「さまざま」はひらがなが一般的です' },
    { pattern: '何故', suggestion: 'なぜ', category: '漢字の開き', message: '「なぜ」はひらがなが一般的です' },
    { pattern: '行なう', suggestion: '行う', category: '送り仮名', message: '送り仮名は「行う」が一般的です' },
    { pattern: '表わす', suggestion: '表す', category: '送り仮名', message: '送り仮名は「表す」が一般的です' },
    { pattern: '断わる', suggestion: '断る', category: '送り仮名', message: '送り仮名は「断る」が一般的です' },
    { pattern: '終る', suggestion: '終わる', category: '送り仮名', message: '送り仮名は「終わる」が一般的です' },
    { pattern: '変る', suggestion: '変わる', category: '送り仮名', message: '送り仮名は「変わる」が一般的です' },
  ];

  // ✍️ 原稿テキストから表記ゆれ候補を検出する
  function checkNotation(text) {
    const source = String(text || '');
    const issues = [];
    const push = (category, match, index, suggestion, message) => {
      issues.push({ category, match, index, suggestion, message });
    };

    // 💡 辞書ベースの検出
    for (const rule of NOTATION_DICTIONARY) {
      let index = source.indexOf(rule.pattern);
      while (index !== -1) {
        push(rule.category, rule.pattern, index, rule.suggestion, rule.message);
        index = source.indexOf(rule.pattern, index + rule.pattern.length);
      }
    }

    // 💡 三点リーダ類のゆれ
    const leaderRules = [
      { regex: /\.{3,}/g, suggestion: '……', message: '半角ピリオドの連続は三点リーダ「……」への統一候補です' },
      { regex: /‥/g, suggestion: '……', message: '二点リーダ「‥」は三点リーダへの統一候補です' },
      { regex: /・{3,}/g, suggestion: '……', message: '中黒の連続は三点リーダへの統一候補です' },
      { regex: /(?<!…)…(?!…)/g, suggestion: '……', message: '三点リーダは2つ重ねる「……」が一般的です' },
    ];
    for (const rule of leaderRules) {
      for (const match of source.matchAll(rule.regex)) {
        push('三点リーダ', match[0], match.index, rule.suggestion, rule.message);
      }
    }

    // 💡 単位表記のゆれ
    const unitRules = [
      { regex: /\d\s*(?:Kg|KG)\b/g, suggestion: 'kg', message: 'キログラムの単位は小文字「kg」が正式です' },
      { regex: /\d\s*(?:Km|KM)\b/g, suggestion: 'km', message: 'キロメートルの単位は小文字「km」が正式です' },
      { regex: /\d\s*(?:Cm|CM)\b/g, suggestion: 'cm', message: 'センチメートルの単位は小文字「cm」が正式です' },
      { regex: /[０-９]+(?:円|個|人|回|分|秒|時間|日|年|km|cm|mm|kg|g|m|%)/g, suggestion: '半角数字', message: '全角数字と単位の組み合わせです。半角数字への統一候補です' },
      { regex: /\d+(?:キロ|センチ|メートル|グラム)(?![ァ-ヶー])/g, suggestion: '単位記号', message: 'カタカナ単位です。記号表記への統一候補です' },
    ];
    for (const rule of unitRules) {
      for (const match of source.matchAll(rule.regex)) {
        push('単位', match[0], match.index, rule.suggestion, rule.message);
      }
    }

    // 💡 その他の代表的なゆれ
    const miscRules = [
      { regex: /[ｱ-ﾝﾞﾟ]+/g, category: '半角カタカナ', suggestion: '全角カタカナ', message: '半角カタカナが含まれています' },
      { regex: /。。+/g, category: '句読点', suggestion: '。', message: '句点が連続しています' },
      { regex: /、、+/g, category: '句読点', suggestion: '、', message: '読点が連続しています' },
      { regex: /[！!？?]{3,}/g, category: '句読点', suggestion: '！？', message: '感嘆符・疑問符が多い箇所です' },
      { regex: /〜/g, category: '波ダッシュ', suggestion: '～', message: '波ダッシュ「〜」と全角チルダ「～」の混在に注意してください' },
    ];
    for (const rule of miscRules) {
      for (const match of source.matchAll(rule.regex)) {
        push(rule.category, match[0], match.index, rule.suggestion, rule.message);
      }
    }

    issues.sort((a, b) => a.index - b.index);
    const byCategory = {};
    for (const issue of issues) byCategory[issue.category] = (byCategory[issue.category] || 0) + 1;
    return { issues, total: issues.length, byCategory };
  }

  // 🔤 フォント名リストを整形して重複を取り除く
  function parseFontList(text) {
    const seen = new Set();
    const fonts = [];
    for (const line of String(text || '').split(/[\n,]/)) {
      const name = line.trim().replace(/^["']|["']$/g, '');
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      fonts.push(name);
    }
    return fonts;
  }

  // 📌 公開するロジック一覧
  const api = {
    PERMISSIONS,
    permissionKeysToBitfield,
    bitfieldToPermissionKeys,
    computeEffectivePermissions,
    TIMESTAMP_FORMATS,
    generateDiscordTimestampTags,
    previewTimestamp,
    relativePreview,
    hexToRgb,
    normalizeHex,
    rgbToHex,
    relativeLuminance,
    contrastRatio,
    contrastGrade,
    suggestColorForBackground,
    evaluateRoleColor,
    normalizeEmbed,
    parseEmojiInventory,
    analyzeEmojiInventory,
    splitCsvLine,
    applyTemplateVariables,
    buildWebhookPayload,
    isLikelyWebhookUrl,
    WEBHOOK_TEMPLATE_EXPORT_FORMAT,
    WEBHOOK_TEMPLATE_EXPORT_VERSION,
    exportWebhookTemplates,
    parseWebhookTemplateImport,
    planWebhookTemplateImport,
    mergeWebhookTemplates,
    nextMuteState,
    escapeHtml,
    generateOverlayHtml,
    checkNotation,
    parseFontList,
  };

  // 💡 Node のテストとブラウザの両方から読めるようにする
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.KigakettoTsudoi = api;
})(typeof window !== 'undefined' ? window : globalThis);
