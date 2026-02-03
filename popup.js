// Popup script

// Chrome compatibility: use chrome when browser is unavailable.
if (typeof browser === 'undefined' && typeof chrome !== 'undefined') {
  var browser = chrome;
}

let blocklist = [];
let config = {};

// ============ Init ============

document.addEventListener('DOMContentLoaded', async () => {
  await loadData();
  setupTabs();
  setupEventListeners();
  render();
});

async function loadData() {
  const blRes = await browser.runtime.sendMessage({ type: 'GET_BLOCKLIST' });
  blocklist = blRes.blocklist || [];
  
  const cfgRes = await browser.runtime.sendMessage({ type: 'GET_CONFIG' });
  config = cfgRes.config || {};
}

// ============ Tabs ============

function setupTabs() {
  document.querySelectorAll('.nav-item').forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;
      
      document.querySelectorAll('.nav-item').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      
      tab.classList.add('active');
      document.getElementById(tabName).classList.add('active');
      
      if (tabName === 'history') {
        renderHistory();
      }
    });
  });
}

// ============ Event Listeners ============

function setupEventListeners() {
  document.getElementById('addSite').addEventListener('click', addSite);
  document.getElementById('newSite').addEventListener('keypress', e => {
    if (e.key === 'Enter') addSite();
  });
  
  document.getElementById('blacklistContainer').addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-remove');
    if (!btn) return;
    const domain = btn.dataset.name;
    const itemId = btn.dataset.id ? Number(btn.dataset.id) : null;
    removeSite(domain, itemId);
  });

  document.getElementById('saveSettings').addEventListener('click', saveSettings);
  
  // Toggle password visibility
  document.querySelectorAll('.toggle-visibility').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.target;
      const input = document.getElementById(targetId);
      if (input.type === 'password') {
        input.type = 'text';
        btn.classList.add('active');
      } else {
        input.type = 'password';
        btn.classList.remove('active');
      }
    });
  });
}

// ============ Render ============

function render() {
  renderBlocklist();
  renderSettings();
  updateStatus();
}

function renderBlocklist() {
  const container = document.getElementById('blacklistContainer');
  
  const websites = blocklist.filter(i => i.item_type === 'website');
  
  if (websites.length === 0) {
    container.innerHTML = '<div class="list-empty">No websites blocked yet</div>';
    return;
  }
  
  container.innerHTML = websites.map(item => `
    <div class="list-item">
      <div class="item-info">
        <span>${item.name}</span>
      </div>
      <button class="btn-remove" data-name="${item.name}" data-id="${item.id || ''}">Remove</button>
    </div>
  `).join('');
}

async function renderHistory() {
  const container = document.getElementById('historyContainer');
  
  const data = await browser.storage.local.get(['history']);
  const allHistory = data.history || [];
  
  const history = allHistory.filter(h => Date.now() - h.timestamp < 24 * 60 * 60 * 1000);
  
  if (history.length === 0) {
    container.innerHTML = '<div class="list-empty">No requests in the last 24 hours</div>';
    return;
  }
  
  container.innerHTML = history.map(item => {
    const escapeHtml = (str) => str ? str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
    const llmResponse = item.message ? escapeHtml(item.message) : '';
    return `
    <div class="history-card">
      <div class="history-header">
        <span class="history-domain">${item.domain || item.url}</span>
        <span class="history-time">${new Date(item.timestamp).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span>
      </div>
      <div class="history-reason">"${escapeHtml(item.reason)}"</div>
      ${llmResponse ? `<div style="color: ${item.approved ? 'var(--sage-dark)' : 'var(--rose-dark)'}; font-size: 0.8rem; margin-bottom: 8px; padding: 8px; background: var(--bg-secondary); border-radius: 6px;"><strong>AI:</strong> ${llmResponse}</div>` : ''}
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span class="badge ${item.approved ? 'badge-approved' : 'badge-denied'}">
          ${item.approved ? '✓ Approved' : '✕ Denied'}
        </span>
        <span style="color: #888; font-size: 0.75rem;">${item.lockTimeMinutes}m</span>
      </div>
    </div>
  `;
  }).join('');
}

function renderSettings() {
  document.getElementById('systemPrompt').value = config.systemPrompt || '';
  document.getElementById('apiKey').value = config.userApiKey || '';
  
  if (config.dailyGoal && config.dailyGoal.date === new Date().toDateString()) {
    document.getElementById('dailyGoal').value = config.dailyGoal.text || '';
  }
}

function updateStatus() {
  const websites = blocklist.filter(i => i.item_type === 'website').length;
  document.getElementById('statusText').textContent = `${websites} site${websites !== 1 ? 's' : ''} blocked`;
}

// ============ Actions ============

async function addSite() {
  const input = document.getElementById('newSite');
  const domain = input.value.trim();
  
  if (!domain) return;
  
  const res = await browser.runtime.sendMessage({ type: 'ADD_TO_BLOCKLIST', domain });
  blocklist = res.blocklist;
  
  input.value = '';
  renderBlocklist();
  updateStatus();
  showToast('Site blocked');
}

async function removeSite(domain, itemId) {
  // Start the removal request flow
  const res = await browser.runtime.sendMessage({ type: 'REQUEST_REMOVAL', domain, itemId });
  
  if (res.error) {
    showToast(res.error);
    return;
  }
  
  if (res.pending) {
    showRemovalModal(res.itemKey, res.domain, res.waitTimeMs);
  }
}

function showRemovalModal(itemKey, domain, waitTimeMs) {
  const modal = document.createElement('div');
  modal.id = 'removalModal';
  modal.className = 'removal-modal-overlay';
  
  const endTime = Date.now() + waitTimeMs;
  
  modal.innerHTML = `
    <div class="removal-modal">
      <div class="removal-header">
        <h2>Remove "${domain}"?</h2>
        <p>Removing sites from your blocklist undermines your focus goals. This requires a waiting period.</p>
      </div>
      <div class="removal-countdown" id="removalCountdown">
        <div class="countdown-circle">
          <span id="countdownTime">${Math.ceil(waitTimeMs / 1000)}</span>
          <span class="countdown-label">seconds</span>
        </div>
        <p>Please wait before confirming...</p>
      </div>
      <div class="removal-confirm hidden" id="removalConfirmSection">
        <label>Type exactly: <strong>"I want to waste my time"</strong></label>
        <input type="text" id="confirmPhrase" placeholder="Type the phrase..." autocomplete="off">
        <p class="removal-hint">This friction is intentional. Protect your focus.</p>
      </div>
      <div class="removal-buttons">
        <button class="btn-cancel" id="cancelRemoval">Keep Blocked</button>
        <button class="btn-confirm" id="confirmRemoval" disabled>Confirm Removal</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  const countdownEl = document.getElementById('countdownTime');
  const countdownSection = document.getElementById('removalCountdown');
  const confirmSection = document.getElementById('removalConfirmSection');
  const confirmBtn = document.getElementById('confirmRemoval');
  const confirmInput = document.getElementById('confirmPhrase');
  
  const updateCountdown = () => {
    const remaining = Math.max(0, endTime - Date.now());
    const seconds = Math.ceil(remaining / 1000);
    countdownEl.textContent = seconds;
    
    if (remaining <= 0) {
      countdownSection.classList.add('hidden');
      confirmSection.classList.remove('hidden');
      confirmBtn.disabled = false;
      confirmInput.focus();
    } else {
      requestAnimationFrame(updateCountdown);
    }
  };
  
  updateCountdown();
  
  confirmInput.addEventListener('input', () => {
    confirmBtn.disabled = confirmInput.value !== 'I want to waste my time';
    if (confirmInput.value === 'I want to waste my time') {
      confirmBtn.classList.add('ready');
    } else {
      confirmBtn.classList.remove('ready');
    }
  });
  
  document.getElementById('cancelRemoval').addEventListener('click', async () => {
    await browser.runtime.sendMessage({ type: 'CANCEL_REMOVAL', itemKey });
    closeRemovalModal();
    showToast('Good choice! Site stays blocked.');
  });
  
  document.getElementById('confirmRemoval').addEventListener('click', async () => {
    const phrase = confirmInput.value;
    const res = await browser.runtime.sendMessage({ 
      type: 'CONFIRM_REMOVAL', 
      itemKey, 
      confirmPhrase: phrase 
    });
    
    if (res.error) {
      showToast(res.error);
      if (res.remainingMs) {
        countdownSection.classList.remove('hidden');
        confirmSection.classList.add('hidden');
        confirmBtn.disabled = true;
        const newEndTime = Date.now() + res.remainingMs;
        const updateAgain = () => {
          const remaining = Math.max(0, newEndTime - Date.now());
          countdownEl.textContent = Math.ceil(remaining / 1000);
          if (remaining <= 0) {
            countdownSection.classList.add('hidden');
            confirmSection.classList.remove('hidden');
            confirmBtn.disabled = false;
          } else {
            requestAnimationFrame(updateAgain);
          }
        };
        updateAgain();
      }
      return;
    }
    
    if (res.removed) {
      blocklist = res.blocklist;
      renderBlocklist();
      updateStatus();
      closeRemovalModal();
      showToast('Site removed from blocklist');
    }
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      browser.runtime.sendMessage({ type: 'CANCEL_REMOVAL', itemKey });
      closeRemovalModal();
    }
  });
}

function closeRemovalModal() {
  const modal = document.getElementById('removalModal');
  if (modal) {
    modal.remove();
  }
}

async function saveSettings() {
  const systemPrompt = document.getElementById('systemPrompt').value.trim();
  const dailyGoalText = document.getElementById('dailyGoal').value.trim();
  const userApiKey = document.getElementById('apiKey').value.trim();
  
  const newConfig = {
    systemPrompt: systemPrompt || undefined,
    userApiKey
  };
  
  if (dailyGoalText) {
    newConfig.dailyGoal = { date: new Date().toDateString(), text: dailyGoalText };
  }
  
  await browser.runtime.sendMessage({ type: 'SAVE_CONFIG', config: newConfig });
  config = { ...config, ...newConfig };
  
  showToast('Settings saved');
}

// ============ Toast ============

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}
