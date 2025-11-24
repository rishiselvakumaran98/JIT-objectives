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
});
