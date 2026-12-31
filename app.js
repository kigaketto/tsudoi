// 📌 道具箱UIの制御
(function () {
  'use strict';
  const L = window.KigakettoTsudoi;
  const $ = (id) => document.getElementById(id);
  const esc = L.escapeHtml;

  // 📌 タブ切り替え
  document.querySelectorAll('#tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === button));
      document.querySelectorAll('section.panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === `panel-${button.dataset.tab}`);
      });
    });
  });

  // 📌 クリップボードへコピーする共通処理
  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      if (button) {
        const original = button.textContent;
        button.textContent = 'コピー済み';
        setTimeout(() => { button.textContent = original; }, 1200);
      }
    } catch {
      window.prompt('コピーしてください', text);
    }
  }

  // 🔐 19. 権限シミュレーターの行を生成する
  const permRows = $('perm-rows');
  permRows.innerHTML = L.PERMISSIONS.map((perm) => `
    <tr>
      <td>${esc(perm.label)} <span class="note">(${perm.bit})</span></td>
      <td><input type="checkbox" class="perm-base" value="${perm.key}" ${['viewChannel', 'sendMessages'].includes(perm.key) ? 'checked' : ''}></td>
      <td>
        <select class="perm-overwrite" data-key="${perm.key}">
          <option value="inherit">継承</option>
          <option value="allow">許可</option>
          <option value="deny">拒否</option>
        </select>
      </td>
      <td class="perm-result" data-key="${perm.key}">-</td>
    </tr>`).join('');

  // 🔐 権限の再計算と表示
  function updatePermissions() {
    const baseKeys = [...document.querySelectorAll('.perm-base:checked')].map((el) => el.value);
    const overwrites = {};
    document.querySelectorAll('.perm-overwrite').forEach((el) => { overwrites[el.dataset.key] = el.value; });
    const { permissions, summary, bitfield } = L.computeEffectivePermissions({
      baseKeys,
      overwrites,
      isOwner: $('perm-owner').checked,
    });
    document.querySelectorAll('.perm-result').forEach((cell) => {
      const allowed = permissions[cell.dataset.key];
      cell.innerHTML = allowed ? '<span class="ok">✅ 可能</span>' : '<span class="ng">🚫 不可</span>';
    });
    const badge = (label, value) => `<span class="badge">${label}: ${value ? '✅' : '🚫'}</span>`;
    $('perm-summary').innerHTML = `
      <p>${badge('閲覧', summary.canView)}${badge('送信', summary.canSend)}${badge('管理', summary.canManage)}${badge('モデレーション', summary.canModerate)}${badge('管理者扱い', summary.isAdmin)}</p>
      <p class="note">ロール権限のビットフィールド: <code>${esc(bitfield)}</code></p>`;
  }
  document.querySelectorAll('.perm-base, .perm-overwrite').forEach((el) => el.addEventListener('change', updatePermissions));
  $('perm-owner').addEventListener('change', updatePermissions);
  $('perm-apply-bitfield').addEventListener('click', () => {
    const keys = new Set(L.bitfieldToPermissionKeys($('perm-bitfield').value));
    document.querySelectorAll('.perm-base').forEach((el) => { el.checked = keys.has(el.value); });
    updatePermissions();
  });
  updatePermissions();

  // 🕐 20. 時刻タグの生成と表示
  function updateTimeTags() {
    const value = $('time-input').value;
    if (!value) { $('time-result').innerHTML = '<p class="note">日時を選んでください。</p>'; return; }
    try {
      const tags = L.generateDiscordTimestampTags(new Date(value));
      $('time-result').innerHTML = tags.map((item) => `
        <div class="copy-row">
          <div class="grow"><strong>${esc(item.label)}</strong> <span class="note">${esc(item.preview)}</span><br><code>${esc(item.tag)}</code></div>
          <button class="sub small" data-copy="${esc(item.tag)}">コピー</button>
        </div>`).join('');
      $('time-result').querySelectorAll('[data-copy]').forEach((button) => {
        button.addEventListener('click', () => copyText(button.dataset.copy, button));
      });
    } catch (error) {
      $('time-result').innerHTML = `<p class="ng">${esc(error.message)}</p>`;
    }
  }
  function setTimeInput(date) {
    const pad = (n) => String(n).padStart(2, '0');
    $('time-input').value = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    updateTimeTags();
  }
  $('time-input').addEventListener('change', updateTimeTags);
  $('time-now').addEventListener('click', () => setTimeInput(new Date()));
  $('time-plus-hour').addEventListener('click', () => setTimeInput(new Date(Date.now() + 3600000)));
  setTimeInput(new Date(Date.now() + 3600000));

  // 🧩 21. Embedプレビューの描画
  let currentEmbed = {};
  function renderEmbed(embed, warnings) {
    currentEmbed = embed;
    const fields = (embed.fields || []).map((field) => `
      <div class="embed-field ${field.inline ? 'inline' : ''}">
        <div class="fname">${esc(field.name)}</div>
        <div class="fvalue">${esc(field.value)}</div>
      </div>`).join('');
    $('embed-preview-area').innerHTML = `
      <div class="embed-preview" style="border-left-color: ${esc(embed.color || '#5865f2')}">
        ${embed.author ? `<div class="embed-author">${esc(embed.author.name)}</div>` : ''}
        ${embed.title ? `<div class="embed-title">${esc(embed.title)}</div>` : ''}
        ${embed.description ? `<div class="embed-desc">${esc(embed.description)}</div>` : ''}
        ${fields ? `<div class="embed-fields">${fields}</div>` : ''}
        ${embed.image ? `<img class="embed-image" src="${esc(embed.image.url)}" alt="">` : ''}
        ${embed.footer ? `<div class="embed-footer">${esc(embed.footer.text)}</div>` : ''}
      </div>`;
    $('embed-warnings').innerHTML = warnings.length
      ? `<div class="warn-box">⚠️ ${warnings.map(esc).join('<br>⚠️ ')}</div>`
      : '';
  }
  $('embed-from-form').addEventListener('click', () => {
    const fields = $('embed-fields').value.split('\n').filter((line) => line.trim()).map((line) => {
      const [name, value, inline] = line.split('|').map((part) => (part || '').trim());
      return { name, value, inline: inline === 'inline' };
    });
    const { embed, warnings } = L.normalizeEmbed({
      author: { name: $('embed-author').value },
      title: $('embed-title').value,
      description: $('embed-desc').value,
      color: $('embed-color').value,
      footer: { text: $('embed-footer').value },
      image: { url: $('embed-image').value },
      fields,
    });
    renderEmbed(embed, warnings);
  });
  $('embed-from-json').addEventListener('click', () => {
    const { embed, warnings } = L.normalizeEmbed($('embed-json').value);
    renderEmbed(embed, warnings);
  });
  $('embed-copy-json').addEventListener('click', (event) => {
    const apiEmbed = { ...currentEmbed };
    if (apiEmbed.color) apiEmbed.color = parseInt(apiEmbed.color.slice(1), 16);
    copyText(JSON.stringify(apiEmbed, null, 2), event.currentTarget);
  });

  // 🎨 22. ロール色判定の表示
  function updateColor() {
    const hex = $('color-hex').value;
    try {
      const { color, results } = L.evaluateRoleColor(hex);
      $('color-picker').value = color;
      $('color-result').innerHTML = `<div class="color-cards">${results.map((item) => `
        <div class="color-card" style="background: ${item.background}">
          <div class="sample-name" style="color: ${color}">サンプル名前</div>
          <p style="color: ${item.background === '#ffffff' ? '#313338' : '#f2f3f5'}">
            ${esc(item.label)}（${item.background}）<br>
            コントラスト比 <strong>${item.ratio.toFixed(2)}</strong> ／ ${esc(item.grade)}
          </p>
          ${item.passesAA
            ? '<p class="ok">✅ この背景では合格です</p>'
            : `<p><span class="swatch" style="background: ${item.suggestion}"></span><code style="color: ${item.background === '#ffffff' ? '#313338' : '#f2f3f5'}">${item.suggestion}</code>
               <button class="sub small" data-copy="${item.suggestion}">代替色をコピー</button></p>`}
        </div>`).join('')}</div>`;
      $('color-result').querySelectorAll('[data-copy]').forEach((button) => {
        button.addEventListener('click', () => copyText(button.dataset.copy, button));
      });
    } catch (error) {
      $('color-result').innerHTML = `<p class="ng">${esc(error.message)}</p>`;
    }
  }
  $('color-picker').addEventListener('input', () => { $('color-hex').value = $('color-picker').value; updateColor(); });
  $('color-hex').addEventListener('input', updateColor);
  updateColor();

  // 😀 23. 絵文字棚卸しの表示
  function inventoryTable(title, items) {
    if (!items.length) return `<h3>${esc(title)}</h3><p class="note">該当なし</p>`;
    return `<h3>${esc(title)}（${items.length}件）</h3>
      <table><thead><tr><th>名前</th><th>種別</th><th>使用回数</th></tr></thead>
      <tbody>${items.map((item) => `<tr><td>${esc(item.name)}</td><td>${esc(item.type)}</td><td>${item.count}</td></tr>`).join('')}</tbody></table>`;
  }
  $('emoji-analyze').addEventListener('click', () => {
    try {
      const items = L.parseEmojiInventory($('emoji-input').value);
      const result = L.analyzeEmojiInventory(items, Number($('emoji-threshold').value));
      $('emoji-result').innerHTML = `
        <p><span class="badge">合計 ${result.total}件</span><span class="badge">総使用回数 ${result.totalUses}</span>
        <span class="badge">未使用 ${result.unused.length}件</span><span class="badge">低使用 ${result.low.length}件</span></p>
        ${inventoryTable('未使用（削除・差し替え候補）', result.unused)}
        ${inventoryTable(`低使用（${result.threshold}回以下）`, result.low)}
        ${inventoryTable('よく使われている', [...result.active].reverse())}`;
    } catch (error) {
      $('emoji-result').innerHTML = `<p class="ng">読み取りに失敗しました: ${esc(error.message)}</p>`;
    }
  });
  $('emoji-sample').addEventListener('click', () => {
    $('emoji-input').value = 'name,count,type\nhappy,320,絵文字\nsleepy,0,絵文字\nwave,3,絵文字\nparty,98,スタンプ\nold_stamp,1,スタンプ\nsparkle,45,絵文字';
  });
  $('emoji-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (file) $('emoji-input').value = await file.text();
  });

  // 📣 24. Webhook定型の保存と送信
  const TEMPLATE_KEY = 'kigaketto-tsudoi:webhook-templates';
  function loadTemplates() {
    try {
      const parsed = JSON.parse(localStorage.getItem(TEMPLATE_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }
  // 💾 テンプレート一覧をlocalStorageへ保存する（容量不足などは呼び出し側で案内する）
  function saveTemplates(templates) {
    localStorage.setItem(TEMPLATE_KEY, JSON.stringify(templates));
  }
  function refreshTemplateList(selectedName) {
    const names = Object.keys(loadTemplates());
    $('webhook-template-list').innerHTML = names.length
      ? names.map((name) => `<option value="${esc(name)}">${esc(name)}</option>`).join('')
      : '<option value="">（保存済みなし）</option>';
    if (selectedName && names.includes(selectedName)) $('webhook-template-list').value = selectedName;
  }
  function collectTemplate() {
    return {
      username: $('webhook-username').value,
      avatarUrl: $('webhook-avatar').value,
      content: $('webhook-content').value,
      server: $('webhook-server').value,
      embedTitle: $('webhook-embed-title').value,
      embedDesc: $('webhook-embed-desc').value,
    };
  }
  function buildCurrentPayload() {
    const template = collectTemplate();
    return L.buildWebhookPayload({
      content: template.content,
      username: template.username,
      avatarUrl: template.avatarUrl,
      variables: { server: template.server },
      embed: { title: template.embedTitle, description: L.applyTemplateVariables(template.embedDesc, { server: template.server }) },
    });
  }
  $('webhook-save').addEventListener('click', () => {
    const name = $('webhook-template-name').value.trim();
    if (!name) { $('webhook-result').innerHTML = '<p class="ng">テンプレート名を入れてください。</p>'; return; }
    const templates = loadTemplates();
    templates[name] = collectTemplate();
    try {
      saveTemplates(templates);
    } catch {
      $('webhook-result').innerHTML = '<p class="ng">保存できませんでした。ブラウザの保存容量を確認するか、不要なテンプレートを削除してください。</p>';
      return;
    }
    refreshTemplateList(name);
    $('webhook-result').innerHTML = `<p class="ok">✅ テンプレート「${esc(name)}」を保存しました（Webhook URLは保存していません）。</p>`;
  });
  $('webhook-load').addEventListener('click', () => {
    const name = $('webhook-template-list').value;
    const template = loadTemplates()[name];
    if (!template) return;
    $('webhook-template-name').value = name;
    $('webhook-username').value = template.username || '';
    $('webhook-avatar').value = template.avatarUrl || '';
    $('webhook-content').value = template.content || '';
    $('webhook-server').value = template.server || '';
    $('webhook-embed-title').value = template.embedTitle || '';
    $('webhook-embed-desc').value = template.embedDesc || '';
  });
  $('webhook-delete').addEventListener('click', () => {
    const name = $('webhook-template-list').value;
    if (!name) return;
    const templates = loadTemplates();
    delete templates[name];
    try {
      saveTemplates(templates);
    } catch {
      $('webhook-result').innerHTML = '<p class="ng">削除を保存できませんでした。ブラウザの保存容量を確認してください。</p>';
      return;
    }
    refreshTemplateList();
    $('webhook-result').innerHTML = `<p class="ok">✅ テンプレート「${esc(name)}」を削除しました。</p>`;
  });
  $('webhook-preview-btn').addEventListener('click', () => {
    const { payload, warnings } = buildCurrentPayload();
    $('webhook-result').innerHTML = `
      ${warnings.length ? `<div class="warn-box">⚠️ ${warnings.map(esc).join('<br>⚠️ ')}</div>` : ''}
      <pre>${esc(JSON.stringify(payload, null, 2))}</pre>`;
  });
  $('webhook-send').addEventListener('click', async () => {
    const url = $('webhook-url').value.trim();
    const { payload, warnings } = buildCurrentPayload();
    if (!L.isLikelyWebhookUrl(url)) {
      $('webhook-result').innerHTML = '<p class="ng">Webhook URLの形が正しくありません。</p>';
      return;
    }
    if (warnings.length && !window.confirm(`警告があります:\n${warnings.join('\n')}\n\nこのまま送信しますか？`)) return;
    if (!window.confirm('Webhookへ送信します。よろしいですか？')) return;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      $('webhook-result').innerHTML = response.ok
        ? '<p class="ok">✅ 送信しました。</p>'
        : `<p class="ng">送信に失敗しました（HTTP ${response.status}）。</p>`;
    } catch (error) {
      $('webhook-result').innerHTML = `<p class="ng">送信に失敗しました: ${esc(error.message)}</p>`;
    }
  });
  refreshTemplateList();

  // 📦 24-2. Webhookテンプレートの書き出し・読み込み
  let pendingImport = null;
  // 💡 読み込み待ちの状態と案内表示を片付ける
  function clearPendingImport() {
    pendingImport = null;
    $('webhook-import-plan').innerHTML = '';
    $('webhook-import-file').value = '';
  }
  $('webhook-export').addEventListener('click', () => {
    try {
      const templates = loadTemplates();
      const text = L.exportWebhookTemplates(templates);
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
      const blob = new Blob([text], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `tsudoi-webhook-templates-${stamp}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      $('webhook-io-result').innerHTML = `<p class="ok">✅ テンプレート${Object.keys(templates).length}件を書き出しました（Webhook URLは含めていません）。</p>`;
    } catch (error) {
      $('webhook-io-result').innerHTML = `<p class="ng">${esc(error.message)}</p>`;
    }
  });
  $('webhook-import-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    $('webhook-io-result').innerHTML = '';
    if (!file) { clearPendingImport(); return; }
    try {
      const imported = L.parseWebhookTemplateImport(await file.text());
      const plan = L.planWebhookTemplateImport(loadTemplates(), imported.templates);
      pendingImport = imported;
      const conflictNames = plan.conflicts.map((name) => `「${esc(name)}」`).join('、');
      $('webhook-import-plan').innerHTML = `
        <p><span class="badge">読み込むテンプレート ${plan.count}件</span><span class="badge">新規 ${plan.newNames.length}件</span><span class="badge">同名の競合 ${plan.conflicts.length}件</span></p>
        ${imported.warnings.length ? `<div class="warn-box">⚠️ ${imported.warnings.map(esc).join('<br>⚠️ ')}</div>` : ''}
        ${plan.conflicts.length ? `
          <p class="name-list">同名のテンプレートが既にあります: ${conflictNames}</p>
          <div class="choice-row" role="radiogroup" aria-label="同名競合時の扱い">
            <label><input type="radio" name="webhook-import-strategy" value="rename" checked> 別名で保存する（既存を残す）</label>
            <label><input type="radio" name="webhook-import-strategy" value="overwrite"> 上書きする（既存を置き換える）</label>
          </div>` : '<p class="note">同名の競合はありません。そのまま追加します。</p>'}
        <button class="action" id="webhook-import-apply">読み込みを実行する</button>
        <button class="sub" id="webhook-import-cancel">やめる</button>`;
      $('webhook-import-cancel').addEventListener('click', () => {
        clearPendingImport();
        $('webhook-io-result').innerHTML = '<p class="note">読み込みを取りやめました。保存済みテンプレートは変わっていません。</p>';
      });
      $('webhook-import-apply').addEventListener('click', () => {
        if (!pendingImport) return;
        const checked = document.querySelector('input[name="webhook-import-strategy"]:checked');
        try {
          const result = L.mergeWebhookTemplates(
            loadTemplates(), pendingImport.templates, checked ? checked.value : 'rename',
          );
          saveTemplates(result.templates);
          const renamedText = result.renamed.length
            ? `<br>別名保存: ${result.renamed.map((item) => `「${esc(item.from)}」→「${esc(item.to)}」`).join('、')}`
            : '';
          const overwrittenText = result.overwritten.length
            ? `<br>上書き: ${result.overwritten.map((name) => `「${esc(name)}」`).join('、')}`
            : '';
          clearPendingImport();
          refreshTemplateList();
          $('webhook-io-result').innerHTML = `<p class="ok">✅ 読み込みが終わりました（新規 ${result.added.length}件、上書き ${result.overwritten.length}件、別名保存 ${result.renamed.length}件）。</p><p class="name-list">${renamedText}${overwrittenText}</p>`;
        } catch (error) {
          $('webhook-io-result').innerHTML = `<p class="ng">読み込みを保存できませんでした。ブラウザの保存容量を確認するか、不要なテンプレートを削除してから、もう一度試してください。（${esc(error.message)}）</p>`;
        }
      });
    } catch (error) {
      clearPendingImport();
      $('webhook-io-result').innerHTML = `<p class="ng">${esc(error.message)}</p><p class="note">保存済みテンプレートは変わっていません。</p>`;
    }
  });

  // 🎙️ 25. ミュート表示の切り替え
  let muteState = 'muted';
  let muteChangedAt = Date.now();
  const muteHistory = [];
  function renderMute() {
    const display = $('mute-display');
    display.className = `mute-display ${muteState}`;
    $('mute-big').textContent = muteState === 'muted' ? '🔇 ミュート中' : '🎙️ 配信中（音声ON）';
  }
  function toggleMute() {
    muteState = L.nextMuteState(muteState);
    muteChangedAt = Date.now();
    muteHistory.unshift({ state: muteState, at: new Date() });
    renderMute();
    $('mute-log').innerHTML = muteHistory.slice(0, 10).map((entry) =>
      `<div class="copy-row"><span>${entry.state === 'muted' ? '🔇 ミュート中' : '🎙️ 音声ON'}</span><span class="note">${esc(entry.at.toLocaleTimeString('ja-JP'))}</span></div>`).join('');
  }
  setInterval(() => {
    const seconds = Math.floor((Date.now() - muteChangedAt) / 1000);
    $('mute-since').textContent = `この状態になってから ${Math.floor(seconds / 60)}分${seconds % 60}秒`;
  }, 1000);
  $('mute-toggle').addEventListener('click', toggleMute);
  document.addEventListener('keydown', (event) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    if (event.key.toLowerCase() === 'm' && $('panel-mute').classList.contains('active')) toggleMute();
  });
  renderMute();

  // 🖥️ 26. オーバーレイ生成
  function currentOverlayHtml() {
    return L.generateOverlayHtml({
      type: $('overlay-type').value,
      title: $('overlay-title').value,
      durationMinutes: Number($('overlay-duration').value),
      targetTime: $('overlay-target').value,
      color: $('overlay-color').value,
      background: $('overlay-bg').value,
      fontSize: Number($('overlay-size').value),
    });
  }
  $('overlay-generate').addEventListener('click', () => {
    $('overlay-preview').srcdoc = currentOverlayHtml();
  });
  $('overlay-download').addEventListener('click', () => {
    const blob = new Blob([currentOverlayHtml()], { type: 'text/html' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `overlay-${$('overlay-type').value}.html`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
  $('overlay-preview').srcdoc = currentOverlayHtml();

  // ✍️ 27. 表記ゆれチェック
  $('notation-check').addEventListener('click', () => {
    const { issues, total, byCategory } = L.checkNotation($('notation-input').value);
    if (!total) {
      $('notation-result').innerHTML = '<p class="ok">✅ 表記ゆれ候補は見つかりませんでした。</p>';
      return;
    }
    const badges = Object.entries(byCategory).map(([category, count]) =>
      `<span class="badge">${esc(category)} ${count}件</span>`).join('');
    $('notation-result').innerHTML = `<p>${badges}</p>
      <table><thead><tr><th>分類</th><th>該当箇所</th><th>位置</th><th>候補・説明</th></tr></thead>
      <tbody>${issues.map((issue) => `<tr>
        <td>${esc(issue.category)}</td>
        <td><code>${esc(issue.match)}</code></td>
        <td>${issue.index + 1}文字目</td>
        <td>→ ${esc(issue.suggestion)}<br><span class="note">${esc(issue.message)}</span></td>
      </tr>`).join('')}</tbody></table>`;
  });
  $('notation-sample').addEventListener('click', () => {
    $('notation-input').value = '今日は沢山の人が集まり、凄い盛り上がりでした...。荷物は5Kgで、距離は１０kmほど。行なう前に確認して下さい。';
  });

  // 🔤 28. フォント比較
  function renderFonts() {
    const fonts = L.parseFontList($('font-list').value);
    const sample = $('font-sample').value;
    const size = Number($('font-size').value) || 28;
    $('font-result').innerHTML = fonts.map((font) => `
      <div class="font-card">
        <div class="font-name">${esc(font)}</div>
        <div class="font-sample" style="font-family: '${esc(font.replace(/'/g, ''))}', sans-serif; font-size: ${size}px">${esc(sample)}</div>
      </div>`).join('') || '<p class="note">フォント名を入れてください。</p>';
  }
  $('font-render').addEventListener('click', renderFonts);
  renderFonts();
})();
