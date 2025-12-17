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

// --- Robust Identification System (JIT-ID) ---

let _overlayContainer = null;
const JIT_ID_ATTR = 'data-jit-id';

function getUniqueId() {
  return Math.random().toString(36).substring(2, 6); // 4-char random ID
}

function createOverlay(rect, id, color) {
  const overlay = document.createElement('div');
  overlay.style.position = 'fixed';
  overlay.style.left = rect.left + 'px';
  overlay.style.top = rect.top + 'px';
  overlay.style.width = rect.width + 'px';
  overlay.style.height = rect.height + 'px';
  overlay.style.outline = `2px dashed ${color}`;
  overlay.style.pointerEvents = 'none';
  overlay.style.zIndex = '2147483647';
  overlay.dataset.jitOverlayId = id;

  const label = document.createElement('span');
  label.textContent = id;
  label.style.position = 'absolute';
  label.style.top = '-14px'; // Position slightly above
  label.style.left = '0px';
  label.style.background = color;
  label.style.color = '#fff';
  label.style.fontSize = '12px';
  label.style.padding = '0px 4px';
  label.style.fontFamily = 'monospace';
  label.style.fontWeight = 'bold';
  overlay.appendChild(label);

  return overlay;
}

// Deep DOM traversal to find and tag actionable elements
function tagPage() {
  unmarkPage(); // Clear existing

  if (!_overlayContainer) {
    _overlayContainer = document.createElement('div');
    _overlayContainer.id = 'jit-overlay-container';
    document.body.appendChild(_overlayContainer);
  }

  const actionables = [];

  function traverse(root) {
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT,
      {
        acceptNode: (node) => {
          return actionable(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
      },
      false
    );

    let node;
    while (node = walker.nextNode()) {
      actionables.push(node);
    }

    // Also check for shadow roots in all elements
    const all = root.querySelectorAll('*');
    all.forEach(el => {
      if (el.shadowRoot) traverse(el.shadowRoot);
    });
  }

  traverse(document);

  let count = 0;
  actionables.forEach(el => {
    // 1. Assign persistent ID if missing
    let id = el.getAttribute(JIT_ID_ATTR);
    if (!id) {
      id = getUniqueId();
      el.setAttribute(JIT_ID_ATTR, id);
    }

    // 2. Create Overlay
    const rects = el.getClientRects();
    if (rects.length > 0) {
      const color = randomHSL();
      // Only outline the first visible rect for clarity
      const rect = rects[0];
      if (rect.width > 5 && rect.height > 5) {
        const overlay = createOverlay(rect, id, color);
        _overlayContainer.appendChild(overlay);
        count++;
      }
    }
  });

  return count;
}

function unmarkPage() {
  if (_overlayContainer) {
    _overlayContainer.innerHTML = '';
  }
}

// Alias for backward compatibility
const markPage = tagPage;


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

// --- Deep Intent Understanding & Event Logging ---
class InteractionLogger {
  constructor() {
    this.clickHistory = []; // {time, target, x, y}
    this.scrollHistory = []; // {time, scrollY}
    this.mouseHistory = []; // {time, x, y}
    this.startTracking();
  }

  startTracking() {
    window.addEventListener('click', (e) => this.logClick(e), { capture: true });
    window.addEventListener('scroll', (e) => this.logScroll(e), { passive: true });
    // Throttle mousemove
    let lastMove = 0;
    window.addEventListener('mousemove', (e) => {
      if (Date.now() - lastMove > 100) { // 10Hz
        this.logMouse(e);
        lastMove = Date.now();
      }
    }, { passive: true });
    
    // Listen for custom Voyager events (or other custom events)
    window.addEventListener('voyager:variable-selected', (e) => this.logCustomEvent('select_variable', e.detail));
  }

  logEventToServer(eventType, summary, details = {}) {
    // Send to background script which then proxies to backend API
    // (Content script cannot access http://localhost directly easily due to CSP, 
    // but background script usually can)
    chrome.runtime.sendMessage({
      type: 'LOG_EVENT',
      payload: {
        timestamp: Date.now(),
        event_type: eventType,
        summary: summary,
        details: details,
        actor: 'user',
        semanticTags: [] // Could be populated based on event type
      }
    });
  }

  logClick(e) {
    const now = Date.now();
    this.clickHistory = this.clickHistory.filter(c => now - c.time < 5000);
    this.clickHistory.push({ time: now, target: e.target, x: e.clientX, y: e.clientY });
    anomalyDetector.checkClickAnomaly(this.clickHistory);
    
    // Log meaningful clicks
    const target = e.target;
    const label = target.innerText || target.getAttribute('aria-label') || target.tagName;
    this.logEventToServer('user_action', `Clicked ${label}`, { 
      action: 'click',  // Add action field
      parameters: { x: e.clientX, y: e.clientY, target: target.tagName }
    });
  }

  logScroll(e) {
    const now = Date.now();
    this.scrollHistory = this.scrollHistory.filter(s => now - s.time < 3000);
    this.scrollHistory.push({ time: now, scrollY: window.scrollY });
    anomalyDetector.checkScrollAnomaly(this.scrollHistory);
    
    // Don't log every scroll event to server, maybe just start/end or significant shifts
  }

  logMouse(e) {
    const now = Date.now();
    this.mouseHistory = this.mouseHistory.filter(m => now - m.time < 3000);
    this.mouseHistory.push({ time: now, x: e.clientX, y: e.clientY });
  }
  
  logCustomEvent(action, data) {
    this.logEventToServer('user_action', `Custom Action: ${action}`, {
      action: action,  // This is crucial - it needs to be in details.action
      parameters: data
    });
  }
}

class AnomalyDetector {
  constructor() {
    this.triggeredAnomalies = new Set(); // Prevent spamming same anomaly

    // Clear cooldowns periodically
    setInterval(() => this.triggeredAnomalies.clear(), 10000);
  }

  trigger(type, details) {
    if (this.triggeredAnomalies.has(type)) return;

    console.log(`[DeepIntent] Anomaly Detected: ${type}`, details);
    this.triggeredAnomalies.add(type);

    // Send to background for immediate router capability
    chrome.runtime.sendMessage({
      type: 'IDLE_DETECTED', // Reuse message type but add specific trigger
      trigger: type
    });
    
    // Log anomaly as event
    interactionLogger.logEventToServer('anomaly', `Anomaly: ${type}`, details);

    // Show visual feedback (optional, maybe subtle toast?)
    // showToast(`Detected: ${type}`);
  }

  checkClickAnomaly(history) {
    if (history.length < 3) return;

    // 1. Rage Click: 3 clicks on same element in < 1s
    const last3 = history.slice(-3);
    const timeSpan = last3[2].time - last3[0].time;
    if (timeSpan < 1000) {
      if (last3[0].target === last3[1].target && last3[1].target === last3[2].target) {
        this.trigger('rage_click', { target: last3[0].target });
      }
    }

    // 2. Dead Click (Simulated): Click on clearly non-interactive element? 
    // Hard to detect reliably without accessibility tree access. Skipping for now.
  }

  checkScrollAnomaly(history) {
    if (history.length < 5) return;

    // 1. Aimless Scrolling: High total distance but low net displacement?
    // Or just "Rapid Scrolling"
    const last = history[history.length - 1];
    const prev = history[history.length - 5];

    const speed = Math.abs(last.scrollY - prev.scrollY) / (last.time - prev.time);

    // 3000px/sec is very fast
    if (speed > 3.0) {
      // Only trigger if sustained? 
      // For now, let's detect "Yo-Yo" scrolling (Up/Down rapidly)
      // This is complex. Let's start with just "Fast Scroll" trigger
      // this.trigger('rapid_scroll', { speed });
    }
  }
}

const interactionLogger = new InteractionLogger();
const anomalyDetector = new AnomalyDetector();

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

  // For React components: Create mount point in regular DOM (not shadow DOM)
  // This allows React (running in page context) to access it
  const reactMountPoint = document.createElement('div');
  reactMountPoint.id = '__jit_react_mount__';
  reactMountPoint.style.padding = '20px';
  reactMountPoint.style.background = '#ffffff';
  reactMountPoint.style.borderRadius = '12px';
  reactMountPoint.style.minHeight = '100px';
  container.appendChild(reactMountPoint);

  // Also keep shadow DOM for non-React widgets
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
  contentWrapper.id = 'widget-content';
  contentWrapper.className = 'widget-content';
  contentWrapper.innerHTML = html;
  shadow.appendChild(contentWrapper);

  document.body.appendChild(container);
}

// Used to ignore stale/overlapping renders (e.g., double message delivery)
let jitReactRenderToken = 0;

/**
 * Inject a React widget with proper rendering
 * @param {Object} response - Contains componentCode, props, widgetType
 */
function injectReactWidget(response) {
  console.log('[Content] Injecting React widget:', response.widgetType);

  // Remove existing widgets
  const existing = document.getElementById('jit-react-widget-container');
  if (existing) existing.remove();

  // Create container
  const container = document.createElement('div');
  container.id = 'jit-react-widget-container';
  container.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 2147483647;
    width: 420px;
    max-height: 80vh;
    overflow: hidden;
    border-radius: 16px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.25);
    background: #fff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  `;

  // Header with close button
  const header = document.createElement('div');
  header.style.cssText = `
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: #fff;
  `;
  
  const title = document.createElement('span');
  title.textContent = `🔮 ${response.props?.title || 'Widget'}`;
  title.style.fontWeight = '600';
  header.appendChild(title);

  const headerButtons = document.createElement('div');
  headerButtons.style.cssText = `
    display: flex;
    gap: 8px;
  `;

  // Minimize button
  const minimizeBtn = document.createElement('button');
  minimizeBtn.innerHTML = '−';
  minimizeBtn.style.cssText = `
    background: rgba(255,255,255,0.2);
    border: none;
    color: #fff;
    width: 24px;
    height: 24px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 16px;
    line-height: 1;
  `;
  minimizeBtn.onclick = () => {
    const content = container.querySelector('#jit-widget-content');
    if (content) {
      content.style.display = content.style.display === 'none' ? 'block' : 'none';
      minimizeBtn.innerHTML = content.style.display === 'none' ? '+' : '−';
    }
  };
  headerButtons.appendChild(minimizeBtn);

  // Close button
  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '×';
  closeBtn.style.cssText = `
    background: rgba(255,255,255,0.2);
    border: none;
    color: #fff;
    width: 24px;
    height: 24px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 18px;
    line-height: 1;
  `;
  closeBtn.onclick = () => container.remove();
  headerButtons.appendChild(closeBtn);
  
  header.appendChild(headerButtons);
  container.appendChild(header);

  // Content area for React component
  const contentArea = document.createElement('div');
  contentArea.id = 'jit-widget-content';
  contentArea.style.cssText = `
    overflow-y: auto;
    max-height: calc(80vh - 50px);
  `;
  container.appendChild(contentArea);

  // React mount point
  const mountPoint = document.createElement('div');
  // Stable ID so the page-context renderer can always find it
  mountPoint.id = 'jit-react-widget-mount';
  contentArea.appendChild(mountPoint);

  document.body.appendChild(container);

  // Tokenize this render to avoid races with overlapping injections
  const renderToken = ++jitReactRenderToken;
  mountPoint.dataset.jitRenderToken = String(renderToken);

  // IMPORTANT: Wait for DOM insertion before rendering
  // Use requestAnimationFrame to ensure DOM is ready
  requestAnimationFrame(() => {
    // Load React libraries and render the component
    loadReactAndRender(mountPoint, response.widgetType, response.props, renderToken);
  });
}

/**
 * Load React/ReactDOM and render the component using pre-built templates
 */
async function loadReactAndRender(mountPoint, widgetType, props, renderToken) {
  console.log('[Content] Loading React runtime...');

  // Check if React is already loaded
  if (!window.React || !window.ReactDOM) {
    try {
      // Load React from extension bundle as external scripts (not inline, to bypass CSP)
      const reactUrl = chrome.runtime.getURL('libs/react.js');
      const reactDomUrl = chrome.runtime.getURL('libs/react-dom.js');
      const widgetTemplatesUrl = chrome.runtime.getURL('widget-templates.js');
      const rendererUrl = chrome.runtime.getURL('react-renderer.js');
      
      await loadScriptExternal(reactUrl);
      await loadScriptExternal(reactDomUrl);
      await loadScriptExternal(widgetTemplatesUrl);
      await loadScriptExternal(rendererUrl);
      
      // Wait for scripts to initialize
      await new Promise(resolve => setTimeout(resolve, 200));
      
      console.log('[Content] React loaded successfully from extension');
      
      // Simple check - if scripts loaded without error, assume success
      console.log('[Content] React scripts injected into page');
      
    } catch (error) {
      console.error('[Content] Failed to load React:', error);
      mountPoint.innerHTML = `
        <div style="padding: 20px; color: #e74c3c;">
          <p><strong>Error:</strong> Failed to load React runtime.</p>
          <p style="font-size: 12px; color: #666;">${error.message}</p>
        </div>
      `;
      return;
    }
  }

  try {
    console.log('[Content] Using pre-built template for:', widgetType);
    console.log('[Content] Props:', props);

    // Abort if this render is stale (another widget injected after this one)
    if (String(renderToken) !== mountPoint.dataset.jitRenderToken) {
      console.log('[Content] Skipping stale render (token mismatch)');
      return;
    }

    // Abort if mount point got removed before we got here
    if (!mountPoint.isConnected) {
      console.log('[Content] Skipping render (mount point disconnected)');
      return;
    }

    const mountId = mountPoint.id || 'jit-react-widget-mount';
    console.log('[Content] Dispatching render for mount:', mountId, 'token:', renderToken);
    
    // Use custom event to trigger rendering in page context
    // This avoids CSP issues with inline scripts
    const renderEvent = new CustomEvent('RENDER_REACT_WIDGET', {
      detail: {
        mountId: mountId,
        widgetType: widgetType,
        props: props,
        renderToken: renderToken
      }
    });
    
    document.dispatchEvent(renderEvent);
    
    console.log('[Content] React render event dispatched');
    
    // Wait a bit and check render status
    setTimeout(() => {
      const status = mountPoint.getAttribute('data-render-status');
      if (status === 'success') {
        console.log('[Content] Widget rendered successfully');
      } else if (status === 'error') {
        console.log('[Content] Widget render failed');
      } else {
        console.log('[Content] Widget render status unknown');
      }
    }, 500);

  } catch (error) {
    console.error('[Content] Failed to inject React component:', error);
    
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = 'padding: 20px; color: #e74c3c;';
    errorDiv.innerHTML = `
      <p><strong>Error:</strong> Failed to render widget.</p>
      <p style="font-size: 12px; color: #666; margin-top: 8px;">${escapeHtml(error.message)}</p>
      <p style="font-size: 11px; margin-top: 8px;">Widget type: ${widgetType}</p>
    `;
    mountPoint.innerHTML = '';
    mountPoint.appendChild(errorDiv);
  }
}

/**
 * Load a script from URL into page context (not content script context)
 */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    // Check if already loaded
    const existingScript = document.querySelector(`script[src="${src}"]`);
    if (existingScript) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    
    // CRITICAL: Append to document.documentElement (not head) to ensure page context
    (document.head || document.documentElement).appendChild(script);
  });
}

/**
 * Load script content and inject as external script (not inline) to bypass CSP
 */
async function loadScriptExternal(url) {
  return new Promise((resolve, reject) => {
    // Check if already loaded
    const existingScript = document.querySelector(`script[src="${url}"]`);
    if (existingScript) {
      resolve();
      return;
    }
    
    const script = document.createElement('script');
    script.src = url;
    script.onload = () => {
      console.log('[Content] Loaded external script:', url);
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load: ${url}`));
    
    // Inject into page (runs in page's window context)
    (document.head || document.documentElement).appendChild(script);
  });
}

/**
 * Escape HTML for safe display
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function executeActions(actions) {
  for (const action of actions) {
    // Current Selector from LLM might be a CSS Selector, but our JIT system works best with IDs.
    // However, the new prompt (Phase 4) will instruct LLM to use IDs.
    // For now, if the selector looks like [data-jit-id="..."], we extract the ID.
    // If it's a generic selector, we might fail to find it via the Debugger's ID lookup 
    // unless we strictly enforce ID usage in the prompt.

    // Check if the element exists in DOM first to avoid roundtrip failure
    const el = document.querySelector(action.selector);
    if (!el) {
      console.warn(`Action failed: Element not found ${action.selector}`);
      continue;
    }

    // Extract the ID if possible, or fallback to the selector?
    // The background script expects `elementId` which maps to `[data-jit-id="..."]`.
    // If the valid JIT ID is missing, we should assign one on the fly?
    // Or we assume `markPage` ran and the selector is `[data-jit-id="abcd"]`

    let elementId = el.getAttribute('data-jit-id');
    if (!elementId) {
      // If element has no ID, assign one now so we can target it via Debugger
      elementId = Math.random().toString(36).substring(2, 6);
      el.setAttribute('data-jit-id', elementId);
    }

    console.log(`[Content] Requesting trusted action '${action.action}' on ${elementId}`);

    try {
      await chrome.runtime.sendMessage({
        type: 'EXECUTE_ACTION',
        payload: {
          action: action.action,
          elementId: elementId,
          value: action.text // optional, for 'type'
        }
      });
      console.log(`[Content] Action success`);

    } catch (e) {
      console.error(`[Content] Action failed:`, e);
    }

    // Small delay between actions
    await new Promise(r => setTimeout(r, 800));
  }
}


function showAssistance(text) {
  console.log('[Content] showAssistance called with:', text);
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

/**
 * Show widget suggestion buttons instead of just text
 * @param {Object} payload - Contains summary, suggestions array, and actions
 */
function showWidgetButtons(payload) {
  console.log('[Content] showWidgetButtons called with:', payload);
  
  // Remove existing overlays
  const existing = document.getElementById('jit-widget-buttons-overlay');
  if (existing) existing.remove();
  const existingAssist = document.getElementById('jit-assistance-overlay');
  if (existingAssist) existingAssist.remove();

  const { summary, suggestions = [], actions = [] } = payload;

  const overlay = document.createElement('div');
  overlay.id = 'jit-widget-buttons-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 2147483647;
    width: 320px;
    max-height: 80vh;
    overflow-y: auto;
    background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
    color: #fff;
    border-radius: 16px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.4);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 14px;
    line-height: 1.5;
  `;

  // Header
  const header = document.createElement('div');
  header.style.cssText = `
    padding: 16px 20px;
    border-bottom: 1px solid rgba(255,255,255,0.1);
    display: flex;
    justify-content: space-between;
    align-items: center;
  `;
  header.innerHTML = `
    <span style="font-weight: 600; font-size: 15px;">🔮 JIT Assistant</span>
    <button id="jit-close-btn" style="
      background: none;
      border: none;
      color: rgba(255,255,255,0.6);
      cursor: pointer;
      font-size: 18px;
      padding: 0;
    ">×</button>
  `;
  overlay.appendChild(header);

  // Summary section
  if (summary) {
    const summaryDiv = document.createElement('div');
    summaryDiv.style.cssText = `
      padding: 12px 20px;
      font-size: 13px;
      color: rgba(255,255,255,0.85);
      background: rgba(255,255,255,0.05);
    `;
    summaryDiv.textContent = summary;
    overlay.appendChild(summaryDiv);
  }

  // Widget buttons section
  if (suggestions.length > 0) {
    const widgetsSection = document.createElement('div');
    widgetsSection.style.cssText = `
      padding: 16px 20px;
    `;

    const widgetsTitle = document.createElement('div');
    widgetsTitle.style.cssText = `
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: rgba(255,255,255,0.5);
      margin-bottom: 12px;
    `;
    widgetsTitle.textContent = 'Available Tools';
    widgetsSection.appendChild(widgetsTitle);

    const widgetsGrid = document.createElement('div');
    widgetsGrid.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 10px;
    `;

    // Widget icon mapping
    const icons = {
      timeline: '📅',
      map: '🗺️',
      datatable: '📊',
      summary: '📋',
      chart: '📈',
      qa: '❓'
    };

    // Widget gradient colors
    const gradients = {
      timeline: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      map: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
      datatable: 'linear-gradient(135deg, #ee9ca7 0%, #ffdde1 100%)',
      summary: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
      chart: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
      qa: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)'
    };

    suggestions.forEach((suggestion, index) => {
      const btn = document.createElement('button');
      btn.className = 'jit-widget-btn';
      btn.dataset.widgetType = suggestion.type;
      btn.dataset.widgetId = suggestion.id;
      btn.dataset.dataHints = JSON.stringify(suggestion.dataHints || []);
      
      btn.style.cssText = `
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        padding: 14px 16px;
        background: ${gradients[suggestion.type] || gradients.summary};
        border: none;
        border-radius: 12px;
        color: #fff;
        cursor: pointer;
        text-align: left;
        transition: transform 0.2s, box-shadow 0.2s;
        box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      `;

      btn.innerHTML = `
        <span style="font-size: 24px;">${suggestion.icon || icons[suggestion.type] || '🔧'}</span>
        <div style="flex: 1;">
          <div style="font-weight: 600; font-size: 14px; margin-bottom: 2px;">${suggestion.title}</div>
          <div style="font-size: 11px; opacity: 0.9;">${suggestion.description}</div>
        </div>
        <span style="font-size: 18px; opacity: 0.7;">→</span>
      `;

      // Hover effects
      btn.onmouseenter = () => {
        btn.style.transform = 'translateX(4px)';
        btn.style.boxShadow = '0 4px 16px rgba(0,0,0,0.3)';
      };
      btn.onmouseleave = () => {
        btn.style.transform = 'translateX(0)';
        btn.style.boxShadow = '0 2px 8px rgba(0,0,0,0.2)';
      };

      // Click handler - generate widget
      btn.onclick = () => handleWidgetButtonClick(suggestion, btn);

      widgetsGrid.appendChild(btn);
    });

    widgetsSection.appendChild(widgetsGrid);
    overlay.appendChild(widgetsSection);
  }

  // Suggested actions section
  if (actions.length > 0) {
    const actionsSection = document.createElement('div');
    actionsSection.style.cssText = `
      padding: 12px 20px;
      border-top: 1px solid rgba(255,255,255,0.1);
    `;

    const actionsTitle = document.createElement('div');
    actionsTitle.style.cssText = `
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: rgba(255,255,255,0.5);
      margin-bottom: 8px;
    `;
    actionsTitle.textContent = 'Suggestions';
    actionsSection.appendChild(actionsTitle);

    const actionsList = document.createElement('ul');
    actionsList.style.cssText = `
      margin: 0;
      padding-left: 20px;
      font-size: 13px;
      color: rgba(255,255,255,0.8);
    `;
    actions.slice(0, 3).forEach(action => {
      const li = document.createElement('li');
      li.style.marginBottom = '4px';
      li.textContent = action;
      actionsList.appendChild(li);
    });
    actionsSection.appendChild(actionsList);
    overlay.appendChild(actionsSection);
  }

  // Dismiss button
  const dismissBtn = document.createElement('button');
  dismissBtn.style.cssText = `
    width: calc(100% - 40px);
    margin: 16px 20px 20px;
    padding: 10px;
    background: rgba(255,255,255,0.1);
    border: none;
    border-radius: 8px;
    color: rgba(255,255,255,0.7);
    cursor: pointer;
    font-size: 13px;
    transition: background 0.2s;
  `;
  dismissBtn.textContent = 'Dismiss';
  dismissBtn.onmouseenter = () => dismissBtn.style.background = 'rgba(255,255,255,0.15)';
  dismissBtn.onmouseleave = () => dismissBtn.style.background = 'rgba(255,255,255,0.1)';
  dismissBtn.onclick = () => overlay.remove();
  overlay.appendChild(dismissBtn);

  document.body.appendChild(overlay);

  // Close button handler
  document.getElementById('jit-close-btn').onclick = () => overlay.remove();
}

/**
 * Handle widget button click - request widget generation
 */
function handleWidgetButtonClick(suggestion, buttonElement) {
  console.log('[Content] Widget button clicked:', suggestion);

  // Show loading state
  const originalHTML = buttonElement.innerHTML;
  buttonElement.disabled = true;
  buttonElement.innerHTML = `
    <span style="font-size: 24px;">⏳</span>
    <div style="flex: 1;">
      <div style="font-weight: 600; font-size: 14px;">Generating...</div>
      <div style="font-size: 11px; opacity: 0.9;">Please wait</div>
    </div>
  `;

  // Get page content for extraction
  const pageContent = document.body.innerText.substring(0, 10000);

  // Send message to background script to generate widget
  chrome.runtime.sendMessage({
    type: 'GENERATE_SPECIFIC_WIDGET',
    payload: {
      widgetType: suggestion.type,
      widgetId: suggestion.id,
      title: suggestion.title,
      dataHints: suggestion.dataHints || [],
      pageContent: pageContent,
      pageUrl: window.location.href,
      pageTitle: document.title
    }
  }, (response) => {
    console.log('[Content] Widget generation response:', response);
    
    if (response && response.success) {
      // Remove the buttons overlay
      const overlay = document.getElementById('jit-widget-buttons-overlay');
      if (overlay) overlay.remove();

      // Inject the widget
      injectReactWidget(response);
    } else {
      // Show error state
      buttonElement.disabled = false;
      buttonElement.innerHTML = originalHTML;
      
      // Show error message
      const errorDiv = document.createElement('div');
      errorDiv.style.cssText = `
        color: #ff6b6b;
        font-size: 12px;
        margin-top: 8px;
        padding: 8px;
        background: rgba(255,0,0,0.1);
        border-radius: 4px;
      `;
      errorDiv.textContent = response?.error || 'Failed to generate widget. Please try again.';
      buttonElement.parentNode.appendChild(errorDiv);
      
      setTimeout(() => errorDiv.remove(), 5000);
    }
  });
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
    // Note: Auto-tagging disabled. Use "Mark Page" button to tag elements.
    // const count = tagPage();
    // console.log(`[Content] Tagged ${count} elements for context.`);

    // Simple DOM Serializer for LLM

    // 2. Simple DOM Serializer for LLM
    // We only want interactive elements and their context/text
    function serializeDOM(root) {
      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        null,
        false
      );

      let output = "";

      function build(node) {
        if (node.nodeType === Node.TEXT_NODE) {
          const txt = node.textContent.replace(/\s+/g, ' ').trim();
          if (txt) output += txt + " ";
          return;
        }

        const el = node;
        // Check if interesting
        const isActionable = actionable(el);
        const id = el.getAttribute(JIT_ID_ATTR);

        if (isActionable && id) {
          const tagName = el.tagName.toLowerCase();
          const label = el.getAttribute('aria-label') || el.name || el.placeholder || "";
          output += `<${tagName} id="${id}" ${label ? `label="${label}"` : ""}>`;
        }

        // Recurse / Traverse children manually? 
        // TreeWalker flattens. Let's do a simple recursive build instead of TreeWalker for structure.
      }

      // Let's use a simpler approach: Query all tagged elements and describe them
      // This is less token-heavy than full HTML.
      const tagged = Array.from(root.querySelectorAll(`[${JIT_ID_ATTR}]`));

      const lines = tagged.map(el => {
        const tag = el.tagName.toLowerCase();
        const id = el.getAttribute(JIT_ID_ATTR);
        // Get text content of the element (up to 50 chars)
        let text = el.innerText ? el.innerText.replace(/\s+/g, ' ').trim().substring(0, 50) : "";
        const label = el.getAttribute('aria-label') || el.getAttribute('name') || el.getAttribute('placeholder') || "";

        return `[${id}] <${tag}> ${text} ${label ? `(${label})` : ""}`;
      });

      return lines.join('\n');
    }

    const domDescription = serializeDOM(document);

    const text = {
      title: document.title,
      url: window.location.href,
      selection: window.getSelection().toString(),
      visibleText: domDescription.substring(0, 8000) || document.body.innerText.substring(0, 5000)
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
    console.log('[Content] Received SHOW_ASSISTANCE:', msg.payload);
    const text = msg.payload?.text || msg.payload || 'The agent detected something but has no specific message.';
    showAssistance(text);
  }
  else if (msg.type === 'SHOW_WIDGET_BUTTONS') {
    console.log('[Content] Received SHOW_WIDGET_BUTTONS:', msg.payload);
    showWidgetButtons(msg.payload);
  }
  else if (msg.type === 'INJECT_REACT_WIDGET') {
    console.log('[Content] Received INJECT_REACT_WIDGET:', msg.payload);
    injectReactWidget(msg.payload);
  }
  else if (msg.type === 'OPEN_CHAT') {
    console.log('[Content] Received OPEN_CHAT:', msg.payload);
    // Signal chatbot widget to open
    window.postMessage({
      type: 'JIT_OPEN_CHAT',
      message: msg.payload?.message || null
    }, '*');
  }
});

// --- Bridge for Page Context Requests ---
window.addEventListener('message', (event) => {
  if (event.source !== window) return;

  if (event.data.type === 'JIT_ANALYZE_REQUEST') {
    console.log('[Content] Received analysis request from page');
    const requestId = event.data.requestId;

    chrome.runtime.sendMessage({ type: 'ANALYZE_CHART' }, (response) => {
      if (chrome.runtime.lastError) {
        console.error("[Content] Runtime error sending analysis:", chrome.runtime.lastError);
        window.postMessage({
          type: 'JIT_ANALYZE_RESPONSE',
          requestId: requestId,
          success: false,
          error: chrome.runtime.lastError.message
        }, '*');
        return;
      }

      window.postMessage({
        type: 'JIT_ANALYZE_RESPONSE',
        requestId: requestId,
        success: response ? response.success : false,
        analysis: response ? response.analysis : null,
        error: response && response.error ? response.error : 'Unknown error from background'
      }, '*');
    });
  }

  // --- Chatbot Message Handler ---
  if (event.data.type === 'JIT_CHAT_MESSAGE') {
    console.log('[Content] Forwarding chat message to background:', event.data.message);
    chrome.runtime.sendMessage({
      type: 'CHAT_MESSAGE',
      message: event.data.message
    }, (response) => {
      if (chrome.runtime.lastError) {
        window.postMessage({
          type: 'JIT_CHAT_RESPONSE',
          response: 'Sorry, there was an error processing your request.',
          actions: []
        }, '*');
        return;
      }

      window.postMessage({
        type: 'JIT_CHAT_RESPONSE',
        response: response?.response || 'No response received.',
        actions: response?.actions || []
      }, '*');
    });
  }

  // --- Action Execution from Chatbot ---
  if (event.data.type === 'JIT_EXECUTE_ACTION') {
    console.log('[Content] Executing action from chatbot:', event.data.action);
    chrome.runtime.sendMessage({
      type: 'EXECUTE_ACTION',
      payload: event.data.action
    }, (response) => {
      window.postMessage({
        type: 'JIT_CHAT_RESPONSE',
        response: response?.success ? 'Action completed successfully!' : `Action failed: ${response?.error}`,
        actions: []
      }, '*');
    });
  }
});
