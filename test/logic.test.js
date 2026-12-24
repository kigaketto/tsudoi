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
