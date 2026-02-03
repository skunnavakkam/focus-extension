// Focus Extension - Website blocker with LLM validation

// Chrome compatibility: use chrome when browser is unavailable.
if (typeof browser === 'undefined' && typeof chrome !== 'undefined') {
  var browser = chrome;
}

// ============ State ============
let blocklist = []; // Array of {id, name, item_type}
let activeSessions = {};
let activeBlockedTabs = {}; // Track tabs viewing blocked content: { tabId: { domain, url } }
let pendingRemovals = {}; // Track pending blocklist removals with delay: { itemId: { expiresAt, domain } }
let config = {
  systemPrompt: getDefaultPrompt(),
  dailyGoal: null,
  userApiKey: ''
};

// ============ Storage ============

async function loadData() {
  const data = await browser.storage.local.get(['config', 'sessions', 'blocklist']);
  config = data.config || { systemPrompt: getDefaultPrompt(), dailyGoal: null, userApiKey: '' };
  activeSessions = data.sessions || {};
  blocklist = data.blocklist || [];
  
  // Clean expired sessions
  const now = Date.now();
  for (const domain in activeSessions) {
    if (activeSessions[domain].expiresAt <= now) {
      delete activeSessions[domain];
    }
  }
  await browser.storage.local.set({ sessions: activeSessions });
}

async function saveConfig() {
  await browser.storage.local.set({ config });
}

async function saveSessions() {
  await browser.storage.local.set({ sessions: activeSessions });
}

async function saveBlocklist() {
  await browser.storage.local.set({ blocklist });
}

function getDefaultPrompt() {
  return `You are a lenient but fair AI bouncer for a focus/blocking app. Your job is to evaluate whether someone's reason for accessing a blocked website is legitimate.

Be understanding and give people the benefit of the doubt. Accept reasons that are:
- Work or study related
- Quick lookups or research
- Time-bounded tasks
- Genuinely productive uses

Be skeptical of reasons that are:
- Vague or generic ("just checking", "bored")
- Obviously procrastination
- Excessive time requests for simple tasks
- Pattern of repeated access without clear purpose

Keep your responses brief and constructive.`;
}

// ============ Domain Helpers ============

function getDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.replace(/^www\./, '');
  } catch (e) {
    return null;
  }
}

function isBlacklisted(url) {
  const hostname = getDomain(url);
  if (!hostname) return false;
  
  return blocklist.some(item => {
    if (item.item_type !== 'website') return false;
    const blockedDomain = item.name.replace(/^www\./, '');
    return hostname === blockedDomain || hostname.endsWith('.' + blockedDomain);
  });
}

function hasActiveSession(domain) {
  const session = activeSessions[domain];
  if (session && Date.now() < session.expiresAt) {
    return true;
  }
  return false;
}

// ============ LLM Validation ============

async function validateWithLLM(reason, domain, minutes) {
  if (!config.userApiKey) {
    return { approved: false, error: 'API key not configured. Add it in Settings.' };
  }
  
  // Get recent history
  const data = await browser.storage.local.get(['history']);
  const allHistory = data.history || [];
  const recentHistory = allHistory
    .filter(h => Date.now() - h.timestamp < 24 * 60 * 60 * 1000)
    .slice(0, 10);
  
  const historyText = recentHistory.length > 0
    ? recentHistory.map(h => 
        `- ${new Date(h.timestamp).toLocaleString()}: ${h.domain} for ${h.lockTimeMinutes}m. Reason: "${h.reason}" (${h.approved ? 'Approved' : 'Denied'})`
      ).join('\n')
    : 'No recent history.';
  
  let goalText = '';
  if (config.dailyGoal) {
    const today = new Date().toDateString();
    if (config.dailyGoal.date === today) {
      goalText = `\nUser's goal for today: "${config.dailyGoal.text}"`;
    }
  }
  
  const userInput = `User wants to access: ${domain}
Time requested: ${minutes} minutes
Reason: "${reason}"${goalText}

Recent history:
${historyText}

Is this legitimate? Respond with ONLY "APPROVED" or "DENIED" followed by a brief explanation.`;

  try {
    console.log('Calling OpenAI Responses API...');
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.userApiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        instructions: config.systemPrompt,
        input: userInput,
        store: false
      })
    });
    
    if (!response.ok) {
      const errorBody = await response.text();
      console.error('OpenAI API error:', response.status, errorBody);
      throw new Error(`API error: ${response.status} - ${errorBody.slice(0, 200)}`);
    }
    
    const data = await response.json();
    console.log('OpenAI response:', JSON.stringify(data, null, 2));
    
    let resultText = '';
    if (data.output && Array.isArray(data.output)) {
      const messageItem = data.output.find(item => item.type === 'message');
      if (messageItem && messageItem.content) {
        const textContent = messageItem.content.find(c => c.type === 'output_text');
        if (textContent && textContent.text) {
          resultText = textContent.text;
        }
      }
    }
    
    console.log('Parsed result:', resultText);
    const approved = resultText.toUpperCase().startsWith('APPROVED');
    return { approved, message: resultText };
    
  } catch (error) {
    console.error('LLM validation error:', error);
    return { approved: false, error: error.message };
  }
}

// ============ Web Request Handling ============

browser.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.type !== "main_frame") {
      return {};
    }

    const domain = getDomain(details.url);
    if (!domain) return {};
    
    if (isBlacklisted(details.url)) {
      if (hasActiveSession(domain)) {
        // Track this tab as viewing blocked content with active session
        activeBlockedTabs[details.tabId] = { domain, url: details.url };
        return {};
      }
      
      // Remove from active tabs if session expired
      delete activeBlockedTabs[details.tabId];
      
      return {
        redirectUrl: browser.runtime.getURL('block.html') + 
          '?url=' + encodeURIComponent(details.url) + 
          '&tabId=' + details.tabId
      };
    }

    return {};
  },
  { urls: ["<all_urls>"] },
  ["blocking"]
);

// Track tab closures to clean up activeBlockedTabs
browser.tabs.onRemoved.addListener((tabId) => {
  delete activeBlockedTabs[tabId];
});

// Monitor tab URL changes (e.g., user navigates away from blocked site)
browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url) {
    const domain = getDomain(changeInfo.url);
    if (domain && activeBlockedTabs[tabId]) {
      const trackedDomain = activeBlockedTabs[tabId].domain;
      // If navigating away from the blocked domain, remove tracking
      if (domain !== trackedDomain && !domain.endsWith('.' + trackedDomain)) {
        delete activeBlockedTabs[tabId];
      }
    }
  }
});

// ============ Message Handling ============

browser.runtime.onMessage.addListener(async (message, sender) => {
  if (message.type === 'CHECK_REASON') {
    const { reason, lockTimeMinutes, url, tabId, dailyGoal } = message;
    const domain = getDomain(url);
    
    if (!domain) {
      return { success: false, error: 'Invalid URL' };
    }
    
    // Save daily goal if provided
    if (dailyGoal && dailyGoal.trim()) {
      config.dailyGoal = { date: new Date().toDateString(), text: dailyGoal.trim() };
      await saveConfig();
    }
    
    const result = await validateWithLLM(reason, domain, lockTimeMinutes);

    // Save to local history
    const data = await browser.storage.local.get(['history']);
    const history = data.history || [];
    history.unshift({
      url,
      domain,
      reason,
      lockTimeMinutes,
      timestamp: Date.now(),
      approved: result.approved,
      message: result.message || result.error
    });
    await browser.storage.local.set({ history: history.slice(0, 100) });
    
    if (result.approved) {
      activeSessions[domain] = {
        expiresAt: Date.now() + lockTimeMinutes * 60000,
        reason
      };
      await saveSessions();
      
      return { success: true };
    } else {
      try {
        await browser.tabs.remove(tabId);
      } catch (e) {
        console.error('Failed to close tab:', e);
      }
      
      return { 
        success: false, 
        error: result.error || result.message || 'Your reason was not convincing enough.' 
      };
    }
  }
  
  else if (message.type === 'GET_BLOCKLIST') {
    return { blocklist };
  }
  
  else if (message.type === 'ADD_TO_BLOCKLIST') {
    const name = message.domain.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0].toLowerCase();
    if (!name) return { blocklist };
    
    if (!blocklist.find(i => i.name === name && i.item_type === 'website')) {
      blocklist.push({ id: Date.now(), name, item_type: 'website' });
      await saveBlocklist();
    }
    
    return { blocklist };
  }
  
  else if (message.type === 'REQUEST_REMOVAL') {
    // Step 1: User requests removal - start the delay timer
    const item = message.itemId
      ? blocklist.find(i => i.id === message.itemId)
      : blocklist.find(i => i.name === message.domain && i.item_type === 'website');
    
    if (!item) {
      return { error: 'Item not found in blocklist' };
    }
    
    const itemKey = item.id || item.name;
    const REMOVAL_DELAY_MS = 5 * 60 * 1000; // 5 minutes
    
    pendingRemovals[itemKey] = {
      expiresAt: Date.now() + REMOVAL_DELAY_MS,
      domain: item.name,
      itemId: item.id
    };
    
    return { 
      pending: true, 
      waitTimeMs: REMOVAL_DELAY_MS,
      itemKey,
      domain: item.name 
    };
  }
  
  else if (message.type === 'CONFIRM_REMOVAL') {
    // Step 2: After delay, user confirms with the phrase
    const { itemKey, confirmPhrase } = message;
    
    const pending = pendingRemovals[itemKey];
    if (!pending) {
      return { error: 'No pending removal request. Please start over.' };
    }
    
    // Check if enough time has passed
    const remainingMs = pending.expiresAt - Date.now();
    if (remainingMs > 0) {
      return { 
        error: `Please wait ${Math.ceil(remainingMs / 1000)} more seconds before confirming.`,
        remainingMs 
      };
    }
    
    // Verify the confirmation phrase
    const expectedPhrase = 'I want to waste my time';
    if (confirmPhrase !== expectedPhrase) {
      return { error: `Incorrect phrase. Please type exactly: "${expectedPhrase}"` };
    }
    
    // Actually remove the item
    blocklist = blocklist.filter(i => i.id !== pending.itemId && i.name !== pending.domain);
    await saveBlocklist();
    
    delete pendingRemovals[itemKey];
    return { blocklist, removed: true };
  }
  
  else if (message.type === 'CANCEL_REMOVAL') {
    const { itemKey } = message;
    delete pendingRemovals[itemKey];
    return { cancelled: true };
  }
  
  else if (message.type === 'GET_CONFIG') {
    return { config };
  }
  
  else if (message.type === 'SAVE_CONFIG') {
    config = { ...config, ...message.config };
    await saveConfig();
    return { success: true };
  }
  
  else if (message.type === 'GET_SESSIONS') {
    return { sessions: activeSessions };
  }
  
  else if (message.type === 'GET_SESSION_FOR_DOMAIN') {
    const domain = message.domain;
    const session = activeSessions[domain];
    if (session && Date.now() < session.expiresAt) {
      return { 
        active: true, 
        expiresAt: session.expiresAt,
        remainingMs: session.expiresAt - Date.now(),
        reason: session.reason 
      };
    }
    return { active: false };
  }
});

// ============ Init ============

loadData();

// Clean expired sessions frequently (every 10 seconds via setInterval for precision)
setInterval(async () => {
  const now = Date.now();
  let changed = false;
  const expiredDomains = [];
  
  for (const domain in activeSessions) {
    if (activeSessions[domain].expiresAt <= now) {
      expiredDomains.push(domain);
      delete activeSessions[domain];
      changed = true;
    }
  }
  
  if (changed) {
    await saveSessions();
    
    // Redirect all tabs viewing expired domains back to block page
    for (const [tabIdStr, tabInfo] of Object.entries(activeBlockedTabs)) {
      const tabId = parseInt(tabIdStr);
      if (expiredDomains.includes(tabInfo.domain)) {
        try {
          const blockUrl = browser.runtime.getURL('block.html') + 
            '?url=' + encodeURIComponent(tabInfo.url) + 
            '&tabId=' + tabId +
            '&expired=true';
          await browser.tabs.update(tabId, { url: blockUrl });
          delete activeBlockedTabs[tabId];
        } catch (e) {
          console.log('Could not redirect tab', tabId, e.message);
          delete activeBlockedTabs[tabId];
        }
      }
    }
  }
  
  // Clean up expired pending removals (10 min after delay expires)
  const REMOVAL_EXPIRY = 10 * 60 * 1000;
  for (const key in pendingRemovals) {
    if (pendingRemovals[key].expiresAt + REMOVAL_EXPIRY < now) {
      delete pendingRemovals[key];
    }
  }
}, 10000);

// Backup alarm for when extension sleeps
browser.alarms.create('cleanSessions', { periodInMinutes: 1 });

browser.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'cleanSessions') {
    const now = Date.now();
    let changed = false;
    const expiredDomains = [];
    
    for (const domain in activeSessions) {
      if (activeSessions[domain].expiresAt <= now) {
        expiredDomains.push(domain);
        delete activeSessions[domain];
        changed = true;
      }
    }
    
    if (changed) {
      await saveSessions();
      
      for (const [tabIdStr, tabInfo] of Object.entries(activeBlockedTabs)) {
        const tabId = parseInt(tabIdStr);
        if (expiredDomains.includes(tabInfo.domain)) {
          try {
            const blockUrl = browser.runtime.getURL('block.html') + 
              '?url=' + encodeURIComponent(tabInfo.url) + 
              '&tabId=' + tabId +
              '&expired=true';
            await browser.tabs.update(tabId, { url: blockUrl });
            delete activeBlockedTabs[tabId];
          } catch (e) {
            console.log('Could not redirect tab', tabId, e.message);
            delete activeBlockedTabs[tabId];
          }
        }
      }
    }
  }
});
