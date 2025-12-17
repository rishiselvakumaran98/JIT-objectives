// JIT Chatbot - Floating Chat Widget
// This script is injected into the page to provide a chat interface

(function () {
  // Prevent double injection
  if (document.getElementById('jit-chatbot-container')) return;

  // --- Create Chat Container ---
  const container = document.createElement('div');
  container.id = 'jit-chatbot-container';
  container.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 2147483647;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  `;

  // --- Chat Button (Toggle) ---
  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'jit-chat-toggle';
  toggleBtn.innerHTML = '💬';
  toggleBtn.style.cssText = `
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: none;
    background: linear-gradient(135deg, #7c3aed, #5b21b6);
    color: white;
    font-size: 24px;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(124, 58, 237, 0.4);
    transition: transform 0.2s, box-shadow 0.2s;
  `;
  toggleBtn.onmouseenter = () => { toggleBtn.style.transform = 'scale(1.1)'; };
  toggleBtn.onmouseleave = () => { toggleBtn.style.transform = 'scale(1)'; };

  // --- Chat Panel ---
  const panel = document.createElement('div');
  panel.id = 'jit-chat-panel';
  panel.style.cssText = `
    display: none;
    position: absolute;
    bottom: 70px;
    right: 0;
    width: 350px;
    height: 450px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.2);
    overflow: hidden;
    flex-direction: column;
  `;

  // --- Panel Header ---
  const header = document.createElement('div');
  header.style.cssText = `
    padding: 14px 16px;
    background: linear-gradient(135deg, #7c3aed, #5b21b6);
    color: white;
    font-weight: 600;
    display: flex;
    justify-content: space-between;
    align-items: center;
  `;
  header.innerHTML = '<span>🤖 JIT Assistant</span>';

  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '×';
  closeBtn.style.cssText = `
    background: none;
    border: none;
    color: white;
    font-size: 24px;
    cursor: pointer;
    line-height: 1;
  `;
  closeBtn.onclick = () => { panel.style.display = 'none'; };
  header.appendChild(closeBtn);

  // --- Messages Area ---
  const messagesArea = document.createElement('div');
  messagesArea.id = 'jit-chat-messages';
  messagesArea.style.cssText = `
    flex: 1;
    overflow-y: auto;
    padding: 12px;
    background: #f9fafb;
  `;

  // --- Input Area ---
  const inputArea = document.createElement('div');
  inputArea.style.cssText = `
    padding: 12px;
    border-top: 1px solid #e5e7eb;
    display: flex;
    gap: 8px;
    background: white;
  `;

  const input = document.createElement('input');
  input.id = 'jit-chat-input';
  input.type = 'text';
  input.placeholder = 'Ask me anything...';
  input.style.cssText = `
    flex: 1;
    padding: 10px 12px;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    font-size: 14px;
    outline: none;
  `;
  input.onfocus = () => { input.style.borderColor = '#7c3aed'; };
  input.onblur = () => { input.style.borderColor = '#d1d5db'; };

  const sendBtn = document.createElement('button');
  sendBtn.innerHTML = '➤';
  sendBtn.style.cssText = `
    padding: 10px 16px;
    background: #7c3aed;
    color: white;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-size: 16px;
  `;

  inputArea.appendChild(input);
  inputArea.appendChild(sendBtn);

  // --- Assemble Panel ---
  panel.appendChild(header);
  panel.appendChild(messagesArea);
  panel.appendChild(inputArea);

  // --- Assemble Container ---
  container.appendChild(panel);
  container.appendChild(toggleBtn);

  // --- Toggle Logic ---
  toggleBtn.onclick = () => {
    const isOpen = panel.style.display === 'flex';
    panel.style.display = isOpen ? 'none' : 'flex';
  };

  // --- Message Functions ---
  // --- Helper: Visual Effects ---
  function showRipple(x, y) {
    const ripple = document.createElement('div');
    ripple.style.cssText = `
        position: fixed;
        left: ${x}px;
        top: ${y}px;
        width: 20px;
        height: 20px;
        background: rgba(255, 0, 0, 0.4);
        border: 2px solid red;
        border-radius: 50%;
        transform: translate(-50%, -50%) scale(0);
        transition: transform 0.4s ease-out, opacity 0.4s ease-out;
        z-index: 2147483646;
        pointer-events: none;
      `;
    document.body.appendChild(ripple);
    requestAnimationFrame(() => {
      ripple.style.transform = 'translate(-50%, -50%) scale(3)';
      ripple.style.opacity = '0';
    });
    setTimeout(() => ripple.remove(), 500);
  }

  // --- Message Functions ---
  function addMessage(content, isUser = false, isAction = false) {
    const msg = document.createElement('div');
    msg.style.cssText = `
      margin-bottom: 10px;
      padding: 10px 14px;
      border-radius: 12px;
      max-width: 85%;
      word-wrap: break-word;
      ${isUser
        ? 'background: #7c3aed; color: white; margin-left: auto;'
        : 'background: white; color: #111; border: 1px solid #e5e7eb;'}
    `;
    msg.textContent = content;

    if (isAction) {
      msg.style.background = '#fef3c7';
      msg.style.borderColor = '#f59e0b';
    }

    messagesArea.appendChild(msg);
    messagesArea.scrollTop = messagesArea.scrollHeight;
  }

  function addActionButtons(actions) {
    // If actions is an empty array or not an array, do nothing
    if (!Array.isArray(actions) || actions.length === 0) return;

    const actionContainer = document.createElement('div');
    actionContainer.style.cssText = `
          margin-bottom: 10px;
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        `;

    const executeAllBtn = document.createElement('button');
    executeAllBtn.textContent = "▶ Execute All Steps";
    executeAllBtn.style.cssText = `
          padding: 8px 12px;
          background: #10b981;
          color: white;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
        `;

    executeAllBtn.onclick = async () => {
      executeAllBtn.disabled = true;
      executeAllBtn.textContent = "Executing...";
      executeAllBtn.style.background = "#6b7280";

      for (const action of actions) {
        addMessage(`Step: ${action.label || action.action}...`, false, true);

        // 1. Locate Element first (simulated via looking for attr)
        // In real version we'd use smartFindElement, for now we rely on background debugger finding it by ID

        // 2. Dispatch to Background Debugger
        await new Promise(resolve => {
          window.postMessage({
            type: 'JIT_EXECUTE_ACTION',
            action: action
          }, '*');

          // Listen for one-time completion (simple timeout for now, ideal would be callback)
          setTimeout(resolve, 1500);
        });
      }

      addMessage("✅ Sequence Completed!", false);
      executeAllBtn.remove();
    };

    actionContainer.appendChild(executeAllBtn);
    messagesArea.appendChild(actionContainer);
    messagesArea.scrollTop = messagesArea.scrollHeight;
  }

  // --- Send Message ---
  function sendMessage() {
    const text = input.value.trim();
    if (!text) return;

    addMessage(text, true);
    input.value = '';

    // Show typing indicator
    const typingId = 'typing-' + Date.now();
    const typing = document.createElement('div');
    typing.id = typingId;
    typing.style.cssText = `
      margin-bottom: 10px;
      padding: 10px 14px;
      background: white;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      color: #9ca3af;
      font-style: italic;
    `;
    typing.textContent = 'Thinking...';
    messagesArea.appendChild(typing);
    messagesArea.scrollTop = messagesArea.scrollHeight;

    // Send to background script
    window.postMessage({
      type: 'JIT_CHAT_MESSAGE',
      message: text
    }, '*');
  }

  sendBtn.onclick = sendMessage;
  input.onkeydown = (e) => {
    if (e.key === 'Enter') sendMessage();
  };

  // --- Listen for Responses ---
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    if (event.data.type === 'JIT_CHAT_RESPONSE') {
      // Remove typing indicator
      const typingEls = messagesArea.querySelectorAll('[id^="typing-"]');
      typingEls.forEach(el => el.remove());

      // Add response
      addMessage(event.data.response);

      // Add action buttons if present
      if (event.data.actions && event.data.actions.length > 0) {
        addActionButtons(event.data.actions);
      }
    }

    if (event.data.type === 'JIT_OPEN_CHAT') {
      panel.style.display = 'flex';
      if (event.data.message) {
        addMessage(event.data.message, false);
      }
    }
  });

  // --- Inject into Page ---
  document.body.appendChild(container);

  // Add welcome message
  setTimeout(() => {
    addMessage("Hi! I'm your JIT Assistant. Ask me anything about this page, or tell me what you'd like to do.", false);
  }, 500);

  console.log('[JIT Chatbot] Initialized');
})();
