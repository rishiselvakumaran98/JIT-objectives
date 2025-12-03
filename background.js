
// Background message router (minimal)
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'MARK_PAGE') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'MARK_PAGE' }, sendResponse);
      }
    });
    return true; // async
  }
  if (msg.type === 'UNMARK_PAGE') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'UNMARK_PAGE' }, sendResponse);
      }
    });
    return true;
  }
  if (msg.type === 'IDLE_DETECTED') {
    if (sender.tab) {
      console.log(`Idle detected on tab ${sender.tab.id}, triggering Router...`);
      runRouter(sender.tab.id);
    }
  }
  if (msg.type === 'CAPTURE_SCREENSHOT') {
    chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 60 }, (screenshotUrl) => {
      sendResponse({ screenshotUrl });
    });
    return true; // async
  }
});

// Passive Trigger: URL Change
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && !tab.url.startsWith('chrome://')) {
    console.log(`URL changed to ${tab.url}, triggering Router...`);
    // Small delay to let page render
    setTimeout(() => runRouter(tabId), 2000);
  }
});

async function runRouter(tabId) {
  try {
    // 1. Capture Screenshot (Handle failure gracefully)
    let screenshotUrl = null;
    try {
      screenshotUrl = await chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 60 });
    } catch (err) {
      console.warn("Screenshot capture failed (likely permission issue), proceeding with text only:", err.message);
    }

    // 2. Get Page Context (Text)
    const textContext = await new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { type: 'GET_PAGE_CONTEXT' }, (response) => {
        if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
        resolve(response);
      });
    });

    // 3. Call Backend Router
    const response = await fetch('http://127.0.0.1:8000/router', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: {
          screenshot: screenshotUrl,
          text: textContext
        }
      })
    });

    if (!response.ok) throw new Error(`Backend error: ${response.status}`);
    const data = await response.json();

    console.log('Router Decision:', data);

    // 4. Dispatch to Content Script
    if (data.modality) {
      switch (data.modality) {
        case 'EXECUTE_ACTIONS':
          chrome.tabs.sendMessage(tabId, {
            type: 'EXECUTE_ACTIONS',
            actions: data.payload.actions
          });
          break;
        default:
          chrome.tabs.sendMessage(tabId, {
            type: data.modality,
            payload: data.payload
          });
          break;
      }
    }

  } catch (err) {
    console.error('Router execution failed:', err);
  }
}

// --- Debugger Execution Handler ---
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'EXECUTE_CODE') {
    const tabId = sender.tab.id;
    const debuggee = { tabId: tabId };

    chrome.debugger.attach(debuggee, "1.3", () => {
      if (chrome.runtime.lastError) {
        console.warn("Debugger attach failed:", chrome.runtime.lastError.message);
        chrome.tabs.sendMessage(tabId, {
          type: 'LOG',
          message: `Debugger attach failed: ${chrome.runtime.lastError.message}`,
          level: 'error'
        });
        return;
      }

      // Wrap code in IIFE to prevent global scope pollution and allow re-execution
      // without "Identifier already declared" errors.
      const scopedCode = `(function() { 
        try {
          ${message.code}
        } catch (e) {
          console.error("Widget Script Error:", e);
          throw e;
        }
      })()`;

      chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", {
        expression: scopedCode,
        includeCommandLineAPI: true,
        returnByValue: true
      }, (result) => {
        if (chrome.runtime.lastError) {
          chrome.tabs.sendMessage(tabId, { type: 'LOG', message: `Debugger exec failed: ${chrome.runtime.lastError.message}`, level: 'error' });
        } else if (result.exceptionDetails) {
          chrome.tabs.sendMessage(tabId, { type: 'LOG', message: `Script exception: ${JSON.stringify(result.exceptionDetails)}`, level: 'error' });
        } else {
          chrome.tabs.sendMessage(tabId, { type: 'LOG', message: `Script executed successfully via Debugger`, level: 'success' });
        }

        // Detach after a short delay to allow async operations? 
        // Or detach immediately. For widgets with event listeners, we might need to stay attached?
        // Actually, event listeners attached via Runtime.evaluate persist even if debugger detaches?
        // No, usually they persist. But let's detach to clear the warning banner if possible.
        // However, if the script defines global functions, they persist.
        chrome.debugger.detach(debuggee, () => {
          if (chrome.runtime.lastError) console.warn("Detach failed:", chrome.runtime.lastError);
        });
      });
    });
  }
});
