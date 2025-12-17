// Background script: Manages trusted debugger execution and router logic via TypeScript backend
// Updated to work with the new Agentic UI Backend

const API_BASE = 'http://localhost:8000';
let attachedTabs = new Set();

// 1. Maintain debugger attachment
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "devtools-jit") {
    port.onMessage.addListener((msg) => {
      if (msg.tabId) {
        // If DevTools opened, ensure we attach debugger
        // attachDebugger(msg.tabId);
      }
    });
  }
});

function attachDebugger(tabId) {
  if (attachedTabs.has(tabId)) return Promise.resolve();
  
  return new Promise((resolve, reject) => {
    chrome.debugger.attach({ tabId }, "1.3", () => {
      if (chrome.runtime.lastError) {
        console.warn(`Debugger attach failed: ${chrome.runtime.lastError.message}`);
        reject(chrome.runtime.lastError);
      } else {
        console.log(`Debugger attached to tab ${tabId}`);
        attachedTabs.add(tabId);
        resolve();
      }
    });
  });
}

// Helper to capture context via debugger
async function captureContext(tabId) {
  const serializerCode = `
    (function() {
      return {
        title: document.title,
        url: window.location.href,
        visibleText: document.body.innerText.substring(0, 3000),
        selection: window.getSelection().toString()
      };
    })()
  `;

  return new Promise((resolve) => {
    chrome.debugger.sendCommand({ tabId }, "Runtime.evaluate", { 
      expression: serializerCode, 
      returnByValue: true 
    }, (domResult) => {
      resolve(domResult?.result?.value || {});
    });
  });
}

// Helper to capture screenshot via debugger
async function captureScreenshot(tabId, quality = 50) {
  return new Promise((resolve) => {
    chrome.debugger.sendCommand({ tabId }, "Page.captureScreenshot", { 
      format: 'jpeg', 
      quality 
    }, (result) => {
      if (chrome.runtime.lastError || !result) {
        resolve(null);
      } else {
        resolve("data:image/jpeg;base64," + result.data);
      }
    });
  });
}

// 2. Handle Messages from Content Script or Panel
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const tabId = sender.tab ? sender.tab.id : request.tabId;

  // ==========================================
  // Event Logging
  // ==========================================
  if (request.type === 'LOG_EVENT') {
    // Proxy logs to Backend API
    fetch(`${API_BASE}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request.payload)
    }).catch(err => console.error("Failed to log event:", err));
    return true; // async
  }

  // ==========================================
  // Feedback Logging (for self-improving system)
  // ==========================================
  if (request.type === 'LOG_FEEDBACK') {
    fetch(`${API_BASE}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        widgetId: request.widgetId,
        accepted: request.accepted,
        details: request.details || {}
      })
    })
    .then(() => sendResponse({ success: true }))
    .catch(err => {
      console.error("Failed to log feedback:", err);
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  // ==========================================
  // Code Execution via Debugger
  // ==========================================
  if (request.type === 'EXECUTE_CODE') {
    // Trusted execution via Debugger
    attachDebugger(tabId).then(() => {
      chrome.debugger.sendCommand({ tabId }, "Runtime.evaluate", { 
        expression: request.code,
        userGesture: true 
      }, (result) => {
        if (chrome.runtime.lastError) {
          console.error("Exec failed:", chrome.runtime.lastError);
        } else if (result.exceptionDetails) {
          console.error("Exec exception:", result.exceptionDetails);
        } else {
          console.log("Exec success");
        }
      });
    }).catch(console.error);
    return true;
  }

  // ==========================================
  // Action Execution (click, type)
  // ==========================================
  if (request.type === 'EXECUTE_ACTION') {
    const { action, elementId, value } = request.payload;
    const selector = `[data-jit-id="${elementId}"]`;

    attachDebugger(tabId).then(() => {
      let script = '';
      if (action === 'click') {
        script = `
          (function() {
            const el = document.querySelector('${selector}');
            if (el) {
              el.click();
              el.focus();
              return true;
            }
            return false;
          })()
        `;
      } else if (action === 'type') {
        script = `
          (function() {
            const el = document.querySelector('${selector}');
            if (el) {
              el.value = '${value}';
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
              return true;
            }
            return false;
          })()
        `;
      }

      chrome.debugger.sendCommand({ tabId }, "Runtime.evaluate", {
        expression: script,
        userGesture: true
      }, (res) => {
        sendResponse({ success: !res.exceptionDetails && res.result.value === true });
      });
    });
    return true;
  }

  // ==========================================
  // Chart Analysis
  // ==========================================
  if (request.type === 'ANALYZE_CHART') {
    attachDebugger(tabId).then(async () => {
      const screenshot = await captureScreenshot(tabId, 60);
      
      if (!screenshot) {
        sendResponse({ success: false, error: 'Failed to capture screenshot' });
        return;
      }
      
      fetch(`${API_BASE}/analyze_chart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: {},
          screenshot: screenshot
        })
      })
      .then(res => res.json())
      .then(data => sendResponse({ success: true, analysis: data.analysis }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    });
    return true;
  }

  // ==========================================
  // Chat Message
  // ==========================================
  if (request.type === 'CHAT_MESSAGE') {
    attachDebugger(tabId).then(async () => {
      const [screenshot, context] = await Promise.all([
        captureScreenshot(tabId, 50),
        captureContext(tabId)
      ]);

      fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: request.message,
          screenshot: screenshot,
          context: context
        })
      })
      .then(res => res.json())
      .then(data => sendResponse(data))
      .catch(err => sendResponse({ response: "Error reaching AI backend: " + err.message }));
    });
    return true;
  }
  
  // ==========================================
  // Idle/Trigger Detection -> Router
  // ==========================================
  if (request.type === 'IDLE_DETECTED') {
    console.log(`[Background] Trigger detected: ${request.trigger || 'idle'}`);
    
    attachDebugger(tabId).then(async () => {
      const [screenshot, context] = await Promise.all([
        captureScreenshot(tabId, 50),
        captureContext(tabId)
      ]);
      
      // Call Router
      fetch(`${API_BASE}/router`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: {
            text: context,
            screenshot: screenshot,
            trigger: request.trigger || 'idle'
          }
        })
      })
      .then(res => res.json())
      .then(data => {
        console.log("[Background] Router response:", data);
        handleRouterResponse(tabId, data);
      })
      .catch(console.error);
    });
  }

  // ==========================================
  // Manual Widget Generation Request
  // ==========================================
  if (request.type === 'GENERATE_WIDGET') {
    fetch(`${API_BASE}/widget/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    })
    .then(res => res.json())
    .then(data => {
      console.log("[Background] Widget generation result:", data);
      sendResponse(data);
      
      // If we have mount instructions, send them to content script
      if (data.instructions && data.instructions.length > 0) {
        for (const instruction of data.instructions) {
          if (instruction.action === 'mount') {
            chrome.tabs.sendMessage(tabId, { 
              type: 'INJECT_WIDGET', 
              payload: { html: `<script>${instruction.componentCode}</script>` }
            });
          }
        }
      }
    })
    .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  // ==========================================
  // Specific Widget Generation Request (from widget buttons)
  // ==========================================
  if (request.type === 'GENERATE_SPECIFIC_WIDGET') {
    console.log('[Background] Generating specific widget:', request.payload);
    
    fetch(`${API_BASE}/widget/generate-specific`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request.payload)
    })
    .then(res => res.json())
    .then(data => {
      console.log("[Background] Specific widget generation result:", data);
      
      if (data.success) {
        // Send the React widget to content script for rendering
        chrome.tabs.sendMessage(tabId, { 
          type: 'INJECT_REACT_WIDGET', 
          payload: data
        });
      }
      
      sendResponse(data);
    })
    .catch(err => {
      console.error('[Background] Widget generation error:', err);
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  // ==========================================
  // Get Framework Stats
  // ==========================================
  if (request.type === 'GET_STATS') {
    fetch(`${API_BASE}/stats`)
      .then(res => res.json())
      .then(data => sendResponse(data))
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  // ==========================================
  // Update UI State
  // ==========================================
  if (request.type === 'UPDATE_STATE') {
    fetch(`${API_BASE}/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request.state)
    })
    .then(() => sendResponse({ success: true }))
    .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  // Pass through MARK_PAGE and UNMARK_PAGE to content script
  if (request.type === 'MARK_PAGE' || request.type === 'UNMARK_PAGE') {
    chrome.tabs.sendMessage(tabId, request, sendResponse);
    return true;
  }

  // Capture screenshot for panel
  if (request.type === 'CAPTURE_SCREENSHOT') {
    chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 50 }, (dataUrl) => {
      sendResponse({ screenshotUrl: dataUrl });
    });
    return true;
  }
});

// ==========================================
// Handle Router Response
// ==========================================
function handleRouterResponse(tabId, data) {
  const modality = data.modality;
  const payload = data.payload;

  switch (modality) {
    case 'SHOW_ASSISTANCE':
      chrome.tabs.sendMessage(tabId, { 
        type: 'SHOW_ASSISTANCE', 
        payload: payload 
      });
      break;

    case 'HIGHLIGHT_ELEMENT':
      chrome.tabs.sendMessage(tabId, { 
        type: 'HIGHLIGHT_ELEMENT', 
        payload: payload 
      });
      break;

    case 'INJECT_WIDGET':
      chrome.tabs.sendMessage(tabId, { 
        type: 'INJECT_WIDGET', 
        payload: payload 
      });
      break;

    case 'SHOW_WIDGET_BUTTONS':
      console.log('[Background] Sending widget buttons to content script:', payload);
      chrome.tabs.sendMessage(tabId, { 
        type: 'SHOW_WIDGET_BUTTONS', 
        payload: payload 
      });
      break;

    case 'EXECUTE_ACTIONS':
      chrome.tabs.sendMessage(tabId, { 
        type: 'EXECUTE_ACTIONS', 
        actions: payload.actions 
      });
      break;

    default:
      console.log('[Background] Unknown modality:', modality);
  }

  // Log the intent info if available
  if (data.intent) {
    console.log(`[Background] Intent: ${data.intent.type} (${(data.intent.confidence * 100).toFixed(0)}%)`);
  }
}

// Clean up detached tabs
chrome.debugger.onDetach.addListener((source) => {
  attachedTabs.delete(source.tabId);
});

console.log('[Background] Agentic UI Background Script loaded');
