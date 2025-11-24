// Register the panel with DevTools
console.log('[JIT DevTools] Registering panel...');

try {
  chrome.devtools.panels.create(
    "JIT Objectives",
    "icon.svg",
    "panel.html",
    (panel) => {
      if (chrome.runtime.lastError) {
        console.error('[JIT DevTools] Error creating panel:', chrome.runtime.lastError);
      } else {
        console.log('[JIT DevTools] Panel created successfully');
        panel.onShown.addListener(() => {
          console.log('[JIT DevTools] Panel shown');
        });
      }
    }
  );
} catch (error) {
  console.error('[JIT DevTools] Exception during panel creation:', error);
}
