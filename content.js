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
    ['INPUT','TEXTAREA','SELECT','BUTTON','IFRAME','VIDEO'].includes(tag) ||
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

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'MARK_PAGE') {
    const count = markPage();
    sendResponse({ count });
  }
  if (msg.type === 'UNMARK_PAGE') {
    unmarkPage();
    sendResponse({ ok: true });
  }
});
