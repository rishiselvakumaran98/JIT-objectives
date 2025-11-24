// Content script: Enhanced markPage with GPT-4V-Act multi-rect detection
let _labels = [];

function randomHSL() {
  const hue = Math.floor(Math.random() * 360);
  return `hsl(${hue}, 70%, 50%)`;
}

function actionable(el) {
  const tag = el.tagName;
  if (!tag) return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none') return false;
  if (el.offsetWidth * el.offsetHeight < 20) return false;
  return (
    ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'IFRAME', 'VIDEO'].includes(tag) ||
    tag === 'A' || el.onclick != null || style.cursor === 'pointer'
  );
}

function markPage() {
  unmarkPage();
  const elements = Array.from(document.querySelectorAll('*')).filter(actionable);
  // Remove parents that contain another actionable child to avoid duplicates.
  const filtered = elements.filter(e => !elements.some(child => child !== e && e.contains(child)));

  let id = 1;
  filtered.forEach(el => {
    const color = randomHSL(); // Random color per element
    const rects = el.getClientRects(); // Multi-rect support

    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (rect.width < 5 || rect.height < 5) continue;

      // Center-point validation: ensure element is actually visible at this rect
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const centerEl = document.elementFromPoint(centerX, centerY);

      // Skip if center point doesn't hit this element or its children (occluded)
      if (centerEl && !el.contains(centerEl) && centerEl !== el) continue;

      const overlay = document.createElement('div');
      overlay.style.position = 'fixed';
      overlay.style.left = rect.left + 'px';
      overlay.style.top = rect.top + 'px';
      overlay.style.width = rect.width + 'px';
      overlay.style.height = rect.height + 'px';
      overlay.style.outline = `2px dashed ${color}`;
      overlay.style.pointerEvents = 'none';
      overlay.style.zIndex = '2147483647';

      // Only show label on first rect of element
      if (i === 0) {
        const label = document.createElement('span');
        label.textContent = id.toString();
        label.style.position = 'absolute';
        label.style.top = '0px';
        label.style.left = '0px';
        label.style.background = color;
        label.style.color = '#fff';
        label.style.fontSize = '10px';
        label.style.padding = '2px 4px';
        label.style.fontFamily = 'monospace';
        overlay.appendChild(label);
      }

      document.body.appendChild(overlay);
      _labels.push(overlay);
    }
    id++;
  });
  return filtered.length;
}

function unmarkPage() {
  _labels.forEach(l => l.remove());
  _labels = [];
}


// --- Idleness Detection ---
let idleTimer;
const IDLE_THRESHOLD = 5000; // 5 seconds

function resetIdleTimer() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    chrome.runtime.sendMessage({ type: 'IDLE_DETECTED' });
  }, IDLE_THRESHOLD);
}

['mousemove', 'keydown', 'scroll', 'click'].forEach(event => {
  window.addEventListener(event, resetIdleTimer, { passive: true });
});
resetIdleTimer();

// --- Modality Handlers ---

function deepQuerySelector(selector, root = document) {
  // Try finding in current root
  try {
    const el = root.querySelector(selector);
    if (el) return el;
  } catch (e) { }

  // Traverse shadow roots
  // Note: This only works for 'open' shadow roots
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
  let node;
  while (node = walker.nextNode()) {
    if (node.shadowRoot) {
      const found = deepQuerySelector(selector, node.shadowRoot);
      if (found) return found;
    }
  }
  return null;
}

function smartFindElement(selector, description) {
  // 1. Try exact selector with deep search (Shadow DOM support)
  let el = deepQuerySelector(selector);
  if (el) return el;

  // 2. Try removing tag name if present (e.g. input[name='q'] -> [name='q'])
  if (selector.includes('[')) {
    try {
      const attrSelector = selector.substring(selector.indexOf('['));
      el = deepQuerySelector(attrSelector);
      if (el) return el;
    } catch (e) { }
  }

  // 3. Try finding by description (aria-label, placeholder, title, name)
  if (description) {
    const lowerDesc = description.toLowerCase();
    // We need to traverse all elements including shadow roots for this too
    // This is expensive, but necessary for "smart" finding in complex apps

    function searchByAttr(root) {
      const candidates = Array.from(root.querySelectorAll('*')); // Check all elements
      for (const cand of candidates) {
        // Check shadow root first
        if (cand.shadowRoot) {
          const found = searchByAttr(cand.shadowRoot);
          if (found) return found;
        }

        // Check attributes
        const attrs = [
          cand.getAttribute('aria-label'),
          cand.getAttribute('placeholder'),
          cand.getAttribute('title'),
          cand.getAttribute('name'),
          cand.innerText?.substring(0, 50) // Also check text content!
        ];

        if (attrs.some(a => a && a.toLowerCase().includes(lowerDesc))) {
          return cand;
        }
      }
      return null;
    }

    return searchByAttr(document);
  }

  return null;
}

function highlightElement(selector, description) {
  const el = smartFindElement(selector, description);
  if (!el) {
    console.warn(`Could not find element to highlight: ${selector} (${description})`);
    return;
  }

  // Remove existing highlights
  document.querySelectorAll('.jit-highlight').forEach(e => e.remove());

  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return; // Skip invisible

  const overlay = document.createElement('div');
  overlay.className = 'jit-highlight';
  overlay.style.position = 'fixed';
  overlay.style.left = rect.left + 'px';
  overlay.style.top = rect.top + 'px';
  overlay.style.width = rect.width + 'px';
  overlay.style.height = rect.height + 'px';
  overlay.style.border = '4px solid #ff0000';
  overlay.style.borderRadius = '4px';
  overlay.style.boxShadow = '0 0 10px rgba(255, 0, 0, 0.5)';
  overlay.style.pointerEvents = 'none';
  overlay.style.zIndex = '2147483647';
  overlay.style.transition = 'all 0.3s ease';

  // Add animation
  overlay.animate([
    { transform: 'scale(1)', opacity: 1 },
    { transform: 'scale(1.05)', opacity: 0.8 },
    { transform: 'scale(1)', opacity: 1 }
  ], {
    duration: 1000,
    iterations: Infinity
  });

  document.body.appendChild(overlay);

  // Auto-remove after 5 seconds
  setTimeout(() => overlay.remove(), 5000);
}

function injectWidget(html) {
  // Remove existing widgets
  const existing = document.getElementById('jit-widget-container');
  if (existing) existing.remove();

  const container = document.createElement('div');
  container.id = 'jit-widget-container';
  container.style.position = 'fixed';
  container.style.bottom = '20px';
  container.style.right = '20px';
  container.style.zIndex = '2147483647';
  container.style.width = '400px'; // Slightly wider
  container.style.minHeight = '200px'; // Ensure visibility
  container.style.maxHeight = '80vh';
  container.style.boxShadow = '0 8px 24px rgba(0,0,0,0.2)';
  container.style.borderRadius = '12px';
  container.style.background = '#ffffff';
  container.style.overflowY = 'auto'; // Allow scrolling
  container.style.display = 'flex';
  container.style.flexDirection = 'column';
  container.style.border = '1px solid #e0e0e0';

  const shadow = container.attachShadow({ mode: 'open' });

  // Inject some base styles into shadow DOM
  const style = document.createElement('style');
  style.textContent = `
    :host { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    * { box-sizing: border-box; }
    .widget-content { padding: 20px; }
  `;
  shadow.appendChild(style);

  const contentWrapper = document.createElement('div');
  contentWrapper.className = 'widget-content';
  contentWrapper.innerHTML = html;
  shadow.appendChild(contentWrapper);

  console.log("[JIT] Injected Widget HTML:", html);

  // Execute scripts found in the HTML by sending them to the Background Script
  // The Background Script uses chrome.debugger to execute code in the Page Context, bypassing CSP.
  const scripts = contentWrapper.querySelectorAll('script');
  scripts.forEach(oldScript => {
    const code = oldScript.textContent;

    // Remove from Shadow DOM to avoid "inline script blocked" errors there
    oldScript.remove();

    // Send to background for execution
    if (code.trim()) {
      chrome.runtime.sendMessage({ type: 'EXECUTE_CODE', code: code });
    }
  });

  // Add close button logic if not present
  if (!shadow.querySelector('.close-btn')) {
    const closeBtn = document.createElement('button');
    closeBtn.innerText = '×';
    closeBtn.style.position = 'absolute';
    closeBtn.style.top = '10px';
    closeBtn.style.right = '10px';
    closeBtn.style.background = 'rgba(0,0,0,0.05)';
    closeBtn.style.border = 'none';
    closeBtn.style.borderRadius = '50%';
    closeBtn.style.width = '24px';
    closeBtn.style.height = '24px';
    closeBtn.style.fontSize = '16px';
    closeBtn.style.lineHeight = '24px';
    closeBtn.style.cursor = 'pointer';
    closeBtn.style.color = '#666';
    closeBtn.style.display = 'flex';
    closeBtn.style.alignItems = 'center';
    closeBtn.style.justifyContent = 'center';
    closeBtn.onclick = () => container.remove();
    shadow.appendChild(closeBtn);
  }

  document.body.appendChild(container);
}

async function executeActions(actions) {
  for (const action of actions) {
    const el = document.querySelector(action.selector);
    if (!el) {
      console.warn(`Action failed: Element not found ${action.selector}`);
      continue;
    }

    if (action.action === 'click') {
      el.click();
    } else if (action.action === 'type') {
      el.value = action.text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Small delay between actions
    await new Promise(r => setTimeout(r, 500));
  }
}


function showAssistance(text) {
  // Remove existing assistance
  const existing = document.getElementById('jit-assistance-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'jit-assistance-overlay';
  overlay.style.position = 'fixed';
  overlay.style.top = '20px';
  overlay.style.right = '20px';
  overlay.style.zIndex = '2147483647';
  overlay.style.width = '300px';
  overlay.style.padding = '15px';
  overlay.style.background = '#333';
  overlay.style.color = '#fff';
  overlay.style.borderRadius = '8px';
  overlay.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
  overlay.style.fontFamily = 'sans-serif';
  overlay.style.fontSize = '14px';
  overlay.style.lineHeight = '1.4';

  const title = document.createElement('div');
  title.innerText = '💡 JIT Assistance';
  title.style.fontWeight = 'bold';
  title.style.marginBottom = '8px';
  title.style.borderBottom = '1px solid #555';
  title.style.paddingBottom = '5px';
  overlay.appendChild(title);

  const content = document.createElement('div');
  content.innerText = text;
  overlay.appendChild(content);

  const closeBtn = document.createElement('button');
  closeBtn.innerText = 'Dismiss';
  closeBtn.style.marginTop = '10px';
  closeBtn.style.background = '#555';
  closeBtn.style.color = 'white';
  closeBtn.style.border = 'none';
  closeBtn.style.padding = '5px 10px';
  closeBtn.style.borderRadius = '4px';
  closeBtn.style.cursor = 'pointer';
  closeBtn.style.width = '100%';
  closeBtn.onclick = () => overlay.remove();
  overlay.appendChild(closeBtn);

  document.body.appendChild(overlay);
}

// --- Message Listener ---
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'MARK_PAGE') {
    const count = markPage();
    sendResponse({ count });
  }
  else if (msg.type === 'UNMARK_PAGE') {
    unmarkPage();
    sendResponse({ ok: true });
  }
  else if (msg.type === 'GET_PAGE_CONTEXT') {
    // Basic text extraction for context
    const text = {
      title: document.title,
      url: window.location.href,
      selection: window.getSelection().toString(),
      visibleText: document.body.innerText.substring(0, 5000) // Cap at 5k chars
    };
    sendResponse(text);
  }
  else if (msg.type === 'HIGHLIGHT_ELEMENT') {
    highlightElement(msg.payload.selector, msg.payload.description);
  }
  else if (msg.type === 'INJECT_WIDGET') {
    injectWidget(msg.payload.html);
  }
  else if (msg.type === 'EXECUTE_ACTIONS') {
    console.log("Executing actions:", msg.actions);
    executeActions(msg.actions);
  }
  else if (msg.type === 'LOG') {
    if (msg.level === 'error') console.error("[Content Script]", msg.message);
    else if (msg.level === 'success') console.log("[Content Script]", msg.message);
    else console.log("[Content Script]", msg.message);
  }
  else if (msg.type === 'SHOW_ASSISTANCE') {
    showAssistance(msg.payload.text);
  }
});
