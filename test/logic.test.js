// 🧪 きがけっと つどいのロジックテスト
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

// 🔐 権限計算のテスト
test('ロール権限とチャンネル上書きから実効権限を計算できる', () => {
  const result = L.computeEffectivePermissions({
    baseKeys: ['viewChannel', 'sendMessages'],
    overwrites: { sendMessages: 'deny', attachFiles: 'allow' },
  });
  assert.equal(result.permissions.viewChannel, true);
  assert.equal(result.permissions.sendMessages, false);
  assert.equal(result.permissions.attachFiles, true);
  assert.equal(result.summary.canView, true);
  assert.equal(result.summary.canSend, false);
});

test('管理者はチャンネル上書きを迂回する', () => {
  const result = L.computeEffectivePermissions({
    baseKeys: ['administrator'],
    overwrites: { viewChannel: 'deny', sendMessages: 'deny' },
  });
  assert.equal(result.summary.isAdmin, true);
  assert.equal(result.summary.canSend, true);
  assert.equal(result.permissions.banMembers, true);
});

test('サーバー所有者は全権限を持つ', () => {
  const result = L.computeEffectivePermissions({ baseKeys: [], isOwner: true });
  assert.equal(result.summary.canManage, true);
  assert.equal(result.permissions.manageRoles, true);
});

test('権限ビットフィールドを往復変換できる', () => {
  const keys = ['viewChannel', 'sendMessages', 'administrator'];
  const bitfield = L.permissionKeysToBitfield(keys);
  assert.deepEqual(L.bitfieldToPermissionKeys(bitfield).sort(), [...keys].sort());
  assert.deepEqual(L.bitfieldToPermissionKeys('不正な値'), []);
});

test('ビットフィールド入力から権限を計算できる', () => {
  const bitfield = L.permissionKeysToBitfield(['viewChannel', 'sendMessages']);
  const result = L.computeEffectivePermissions({ bitfield });
  assert.equal(result.summary.canSend, true);
});

// 🕐 時刻タグのテスト
test('Discord時刻タグを全形式生成できる', () => {
  const date = new Date('2026-12-25T21:00:00+09:00');
  const tags = L.generateDiscordTimestampTags(date);
  assert.equal(tags.length, 7);
  const unix = Math.floor(date.getTime() / 1000);
  assert.equal(tags.find((t) => t.format === 'F').tag, `<t:${unix}:F>`);
  assert.equal(tags.find((t) => t.format === 'R').tag, `<t:${unix}:R>`);
});

test('不正な日時では時刻タグ生成が失敗する', () => {
  assert.throws(() => L.generateDiscordTimestampTags('not-a-date'));
});

test('相対時間のプレビューを作れる', () => {
  const now = new Date('2026-12-24T12:00:00+09:00');
  assert.equal(L.relativePreview(new Date(now.getTime() + 3600000), now), '1時間後');
  assert.equal(L.relativePreview(new Date(now.getTime() - 86400000 * 2), now), '2日前');
});

// 🎨 コントラスト判定のテスト
test('白と黒のコントラスト比は21になる', () => {
  assert.ok(Math.abs(L.contrastRatio('#ffffff', '#000000') - 21) < 0.01);
});

test('同じ色同士のコントラスト比は1になる', () => {
  assert.ok(Math.abs(L.contrastRatio('#5865f2', '#5865f2') - 1) < 0.001);
});

test('短縮形のカラー表記を正規化できる', () => {
  assert.equal(L.normalizeHex('#fff'), '#ffffff');
  assert.equal(L.normalizeHex('5865F2'), '#5865f2');
  assert.equal(L.normalizeHex('not-a-color'), null);
});

test('ロール色評価で代替色がAAを満たす', () => {
  const evaluation = L.evaluateRoleColor('#ffff00');
  for (const result of evaluation.results) {
    assert.ok(L.contrastRatio(result.suggestion, result.background) >= 4.5,
      `${result.label} の代替色 ${result.suggestion} がAAを満たしません`);
  }
});

test('合格している色はそのまま代替色になる', () => {
  assert.equal(L.suggestColorForBackground('#000000', '#ffffff'), '#000000');
});

// 🧩 Embed正規化のテスト
test('EmbedのJSONを正規化できる', () => {
  const { embed, warnings } = L.normalizeEmbed('{"title":"お知らせ","description":"本文","color":5793266}');
  assert.equal(embed.title, 'お知らせ');
  assert.equal(embed.color, '#5865f2');
  assert.deepEqual(warnings, []);
});

test('Webhook形式のEmbedを取り出せる', () => {
  const { embed } = L.normalizeEmbed({ embeds: [{ title: '先頭' }, { title: '2件目' }] });
  assert.equal(embed.title, '先頭');
});

test('Embedの文字数超過を警告する', () => {
  const { warnings } = L.normalizeEmbed({ title: 'あ'.repeat(300) });
  assert.equal(warnings.length, 1);
});

test('壊れたJSONでは警告を返す', () => {
  const { warnings } = L.normalizeEmbed('{壊れている');
  assert.equal(warnings.length, 1);
});

// 😀 絵文字棚卸しのテスト
test('CSV形式の棚卸しデータを読み取れる', () => {
  const items = L.parseEmojiInventory('name,count,type\nhappy,120,絵文字\nsleepy,0,絵文字');
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { name: 'happy', count: 120, type: '絵文字' });
});

test('JSON形式の棚卸しデータを読み取れる', () => {
  const items = L.parseEmojiInventory('[{"name":"wave","count":3}]');
  assert.equal(items[0].name, 'wave');
  assert.equal(items[0].count, 3);
});

test('クォート内のカンマを含むCSVを読める', () => {
  const items = L.parseEmojiInventory('name,count\n"hello,world",10');
  assert.equal(items[0].name, 'hello,world');
});

test('未使用と低使用を分類できる', () => {
  const items = L.parseEmojiInventory('name,count\na,0\nb,3\nc,100');
  const result = L.analyzeEmojiInventory(items, 5);
  assert.deepEqual(result.unused.map((i) => i.name), ['a']);
  assert.deepEqual(result.low.map((i) => i.name), ['b']);
  assert.deepEqual(result.active.map((i) => i.name), ['c']);
  assert.equal(result.totalUses, 103);
});

// 📣 Webhookのテスト
test('テンプレート変数を置換できる', () => {
  const text = L.applyTemplateVariables('{server} のお知らせ {unknown}', { server: 'つどいの場' });
  assert.equal(text, 'つどいの場 のお知らせ {unknown}');
});

test('Webhookペイロードを組み立てられる', () => {
  const { payload, warnings } = L.buildWebhookPayload({
    content: 'こんにちは',
    username: 'お知らせ',
    embed: { title: '題名', description: '本文', color: '#5865f2' },
  });
  assert.equal(payload.content, 'こんにちは');
  assert.equal(payload.embeds[0].color, 0x5865f2);
  assert.deepEqual(warnings, []);
});

test('空のWebhookペイロードは警告する', () => {
  const { warnings } = L.buildWebhookPayload({});
  assert.ok(warnings.length >= 1);
});

test('Webhook URLらしい形を判定できる', () => {
  assert.equal(L.isLikelyWebhookUrl('https://discord.com/api/webhooks/123456789/abcdef-XYZ_123'), true);
  assert.equal(L.isLikelyWebhookUrl('https://example.com/api/webhooks/123/abc'), false);
  assert.equal(L.isLikelyWebhookUrl(''), false);
});

// 📦 Webhookテンプレート書き出し・読み込みのテスト
const sampleTemplates = {
  定例お知らせ: {
    username: 'お知らせ',
    avatarUrl: 'https://example.com/icon.png',
    content: '【お知らせ】{date} の定例会は21時からです',
    server: 'つどいの場',
    embedTitle: '定例会',
    embedDesc: '場所はボイスチャンネルです',
  },
  募集: {
    username: '',
    avatarUrl: '',
    content: '{server} で募集します',
    server: 'つどいの場',
    embedTitle: '',
    embedDesc: '',
  },
};

test('テンプレートの書き出し→読み込みで内容が一致する', () => {
  const exported = L.exportWebhookTemplates(sampleTemplates, '2026-12-25T00:00:00.000Z');
  const parsed = JSON.parse(exported);
  assert.equal(parsed.format, L.WEBHOOK_TEMPLATE_EXPORT_FORMAT);
  assert.equal(parsed.version, L.WEBHOOK_TEMPLATE_EXPORT_VERSION);
  const imported = L.parseWebhookTemplateImport(exported);
  assert.equal(imported.count, 2);
  assert.deepEqual(imported.templates, sampleTemplates);
  assert.deepEqual(imported.warnings, []);
});

test('書き出しファイルにWebhook URLが含まれない', () => {
  const secretUrl = 'https://discord.com/api/webhooks/123456789/abcdef-XYZ_123';
  const exported = L.exportWebhookTemplates({
    秘密入り: {
      username: 'お知らせ',
      avatarUrl: secretUrl,
      content: `連絡先は ${secretUrl} です`,
      server: '',
      embedTitle: '',
      embedDesc: '',
      webhookUrl: secretUrl,
      webhook_url: secretUrl,
      token: 'secret-token-value',
    },
  }, '2026-12-25T00:00:00.000Z');
  assert.ok(!exported.includes(secretUrl));
  assert.ok(!exported.includes('/api/webhooks/'));
  assert.ok(!exported.includes('secret-token-value'));
  assert.ok(!exported.includes('webhookUrl'));
  const imported = L.parseWebhookTemplateImport(exported);
  assert.equal(imported.templates.秘密入り.avatarUrl, '');
  assert.ok(!imported.templates.秘密入り.content.includes('/api/webhooks/'));
});

test('読み込み時にWebhook URLの項目を取り込まず警告する', () => {
  const secretUrl = 'https://discord.com/api/webhooks/123456789/abcdef-XYZ_123';
  const imported = L.parseWebhookTemplateImport(JSON.stringify({
    format: L.WEBHOOK_TEMPLATE_EXPORT_FORMAT,
    version: 1,
    templates: [{ name: '外部から', content: '本文', webhookUrl: secretUrl, 知らない項目: '値' }],
  }));
  assert.equal(imported.count, 1);
  assert.equal(imported.templates.外部から.content, '本文');
  assert.ok(!JSON.stringify(imported.templates).includes(secretUrl));
  assert.equal(imported.warnings.length, 2);
});

test('名前→中身の対応表だけの形も読み込める', () => {
  const imported = L.parseWebhookTemplateImport(JSON.stringify(sampleTemplates));
  assert.equal(imported.count, 2);
  assert.deepEqual(imported.templates, sampleTemplates);
});

test('壊れたJSONでは復旧案内付きで失敗する', () => {
  assert.throws(
    () => L.parseWebhookTemplateImport('{壊れている'),
    /JSONとして読めませんでした.*書き出したファイルを編集せず/,
  );
  assert.throws(() => L.parseWebhookTemplateImport(''), /中身が空です/);
  assert.throws(() => L.parseWebhookTemplateImport('42'), /想定と違う形式/);
});

test('想定外の形式では復旧案内付きで失敗する', () => {
  assert.throws(
    () => L.parseWebhookTemplateImport('{"format":"other-tool","version":1,"templates":[]}'),
    /書き出しファイルではありません/,
  );
  assert.throws(
    () => L.parseWebhookTemplateImport(JSON.stringify({
      format: L.WEBHOOK_TEMPLATE_EXPORT_FORMAT, version: 99, templates: [],
    })),
    /形式の版に対応していません/,
  );
  assert.throws(
    () => L.parseWebhookTemplateImport(JSON.stringify({
      format: L.WEBHOOK_TEMPLATE_EXPORT_FORMAT, version: 1, templates: [],
    })),
    /0件です/,
  );
  assert.throws(
    () => L.parseWebhookTemplateImport('[{"name":"x","content":123}]'),
    /文字列である必要があります/,
  );
  assert.throws(
    () => L.parseWebhookTemplateImport('[{"name":"同じ","content":"a"},{"name":"同じ","content":"b"}]'),
    /重複しています/,
  );
  assert.throws(
    () => L.parseWebhookTemplateImport('[{"name":"__proto__","content":"a"}]'),
    /使えません/,
  );
});

test('読み込み前に件数と同名競合を数えられる', () => {
  const plan = L.planWebhookTemplateImport(sampleTemplates, {
    定例お知らせ: { content: '新しい本文' },
    新規: { content: '新規の本文' },
  });
  assert.equal(plan.count, 2);
  assert.deepEqual(plan.conflicts, ['定例お知らせ']);
  assert.deepEqual(plan.newNames, ['新規']);
});

test('同名競合を上書きで取り込める', () => {
  const result = L.mergeWebhookTemplates(sampleTemplates, {
    定例お知らせ: { content: '上書き後の本文' },
    新規: { content: '新規の本文' },
  }, 'overwrite');
  assert.equal(result.templates.定例お知らせ.content, '上書き後の本文');
  assert.equal(result.templates.新規.content, '新規の本文');
  assert.deepEqual(result.overwritten, ['定例お知らせ']);
  assert.deepEqual(result.added, ['新規']);
  // 💡 元の一覧は書き換えない
  assert.equal(sampleTemplates.定例お知らせ.content, '【お知らせ】{date} の定例会は21時からです');
});

test('同名競合を別名保存で取り込める', () => {
  const existing = {
    ...sampleTemplates,
    '定例お知らせ（読み込み）': { content: '既にある別名' },
  };
  const result = L.mergeWebhookTemplates(existing, {
    定例お知らせ: { content: '読み込んだ本文' },
  }, 'rename');
  assert.equal(result.templates.定例お知らせ.content, sampleTemplates.定例お知らせ.content);
  assert.equal(result.templates['定例お知らせ（読み込み）'].content, '既にある別名');
  assert.equal(result.templates['定例お知らせ（読み込み2）'].content, '読み込んだ本文');
  assert.deepEqual(result.renamed, [{ from: '定例お知らせ', to: '定例お知らせ（読み込み2）' }]);
});

test('テンプレートがなければ書き出しは失敗する', () => {
  assert.throws(() => L.exportWebhookTemplates({}), /書き出すテンプレートがありません/);
});

// 🎙️ ミュート表示のテスト
test('ミュート状態を切り替えられる', () => {
  assert.equal(L.nextMuteState('muted'), 'live');
  assert.equal(L.nextMuteState('live'), 'muted');
});

// 🖥️ オーバーレイ生成のテスト
test('時計オーバーレイの単体HTMLを生成できる', () => {
  const html = L.generateOverlayHtml({ type: 'clock', title: '現在時刻' });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('現在時刻'));
  assert.ok(!html.includes('http://') && !html.includes('https://'));
});

test('オーバーレイの見出しはエスケープされる', () => {
  const html = L.generateOverlayHtml({ type: 'break', title: '<script>alert(1)</script>', durationMinutes: 10 });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

// ✍️ 表記ゆれ検出のテスト
test('漢字の開き候補を検出できる', () => {
  const { issues } = L.checkNotation('沢山の人が集まり、凄い盛り上がりでした。');
  const matches = issues.map((issue) => issue.match);
  assert.ok(matches.includes('沢山'));
  assert.ok(matches.includes('凄い'));
});

test('三点リーダのゆれを検出できる', () => {
  const { issues } = L.checkNotation('待って...本当に？');
  assert.ok(issues.some((issue) => issue.category === '三点リーダ'));
});

test('単位表記のゆれを検出できる', () => {
  const { issues } = L.checkNotation('荷物は5Kgで、距離は１０kmほどです。');
  assert.ok(issues.filter((issue) => issue.category === '単位').length >= 2);
});

test('送り仮名の候補を検出できる', () => {
  const { issues } = L.checkNotation('明日、行なう予定です。');
  assert.ok(issues.some((issue) => issue.match === '行なう' && issue.suggestion === '行う'));
});

test('問題のない文章では候補が出ない', () => {
  const { total } = L.checkNotation('今日は良い天気です。明日も晴れるでしょう。');
  assert.equal(total, 0);
});

// 🔤 フォントリストのテスト
test('フォント名リストを整形して重複を取り除ける', () => {
  const fonts = L.parseFontList('Yu Gothic UI\nMeiryo\nyu gothic ui\n\n"Consolas"');
  assert.deepEqual(fonts, ['Yu Gothic UI', 'Meiryo', 'Consolas']);
});

// 💡 HTMLエスケープのテスト
test('HTMLエスケープができる', () => {
  assert.equal(L.escapeHtml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});
