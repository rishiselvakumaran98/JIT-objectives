// Panel logic implementing full Poppins flow
const API_BASE = 'http://localhost:8000';

const statusBar = document.getElementById('statusBar');
const errorMsg = document.getElementById('errorMsg');
const induceBtn = document.getElementById('induceBtn');
const markBtn = document.getElementById('markBtn');
const unmarkBtn = document.getElementById('unmarkBtn');
const refreshBtn = document.getElementById('refreshBtn'); // New button
const induceView = document.getElementById('induceView');
const objectivesView = document.getElementById('objectivesView');
const detailView = document.getElementById('detailView');

let state = {
  context: null,
  objectives: [],
  selectedObjective: null,
  mode: null, // 'experts' or 'tools'
  experts: [],
  tools: [],
  activeItem: null // active expert or tool
};

function setStatus(msg) {
  statusBar.textContent = msg;
}

function setError(msg) {
  errorMsg.textContent = msg;
  setTimeout(() => errorMsg.textContent = '', 5000);
}

function showView(view) {
  induceView.classList.add('hidden');
  objectivesView.classList.add('hidden');
  detailView.classList.add('hidden');
  view.classList.remove('hidden');
}

// Capture context (screenshot + text)
async function captureContext() {
  // 1. Capture Screenshot via Background Script (chrome.tabs is not available in panel)
  let screenshot = null;
  try {
    screenshot = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'CAPTURE_SCREENSHOT' }, (response) => {
        resolve(response ? response.screenshotUrl : null);
      });
    });
  } catch (e) {
    console.warn('Screenshot failed:', e);
  }

  // 2. Capture Text via DevTools API (chrome.scripting is not available in panel)
  const textContext = await new Promise((resolve) => {
    chrome.devtools.inspectedWindow.eval(`
      ({
        title: document.title,
        url: window.location.href,
        selection: window.getSelection().toString(),
        visibleText: document.body.innerText ? document.body.innerText.substring(0, 3000) : ''
      })
    `, (result, isException) => {
      if (isException) {
        console.warn('Text capture failed:', isException);
        resolve({ title: '', url: '', selection: '', visibleText: '' });
      } else {
        resolve(result);
      }
    });
  });

  return {
    screenshot,
    text: textContext
  };
}

// Reusable Induction Logic
async function induceObjectives() {
  try {
    induceBtn.disabled = true;
    refreshBtn.disabled = true;

    // Clear previous views if refreshing
    state.objectives = [];
    objectivesView.innerHTML = '<span class="loading">Analyzing new context...</span>';
    showView(objectivesView); // Switch to list view immediately to show loading state

    setStatus('Capturing context...');
    state.context = await captureContext();

    setStatus('Inducing objectives...');
    const resp = await fetch(`${API_BASE}/induce`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.context)
    });

    if (!resp.ok) throw new Error(`Server error: ${resp.statusText}`);

    const data = await resp.json();
    state.objectives = data.objectives || [];
    renderObjectives();
    setStatus('Ready');
  } catch (err) {
    console.error(err);
    setError(err.message);
    setStatus('Error');
    // Go back to start if failed
    showView(induceView);
  } finally {
    induceBtn.disabled = false;
    refreshBtn.disabled = false;
  }
}

// Event Listeners
induceBtn.addEventListener('click', induceObjectives);
refreshBtn.addEventListener('click', induceObjectives);

function renderObjectives() {
  objectivesView.innerHTML = '<h2 style="font-size:13px;margin:0 0 8px;font-weight:600;">Select an Objective</h2>';
  state.objectives.forEach((obj, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <h3>${obj.name}</h3>
        <span class="weight">${obj.weight}/10</span>
      </div>
      <p>${obj.description}</p>
    `;
    card.onclick = () => selectObjective(obj);
    objectivesView.appendChild(card);
  });
  showView(objectivesView);
}

async function selectObjective(obj) {
  state.selectedObjective = obj;
  state.mode = 'experts';
  state.activeItem = null;
  await generateExperts();
}

async function generateExperts() {
  try {
    setStatus('Generating experts...');
    const resp = await fetch(`${API_BASE}/generate_experts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: state.context,
        objective: state.selectedObjective
      })
    });
    if (!resp.ok) throw new Error('Failed to generate experts');
    const data = await resp.json();
    state.experts = data.experts || [];
    renderDetailView();
    setStatus('Ready');
  } catch (err) {
    setError(err.message);
    setStatus('Error');
  }
}

async function generateTools() {
  try {
    setStatus('Generating tools...');
    const resp = await fetch(`${API_BASE}/generate_tool_design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: state.context,
        objective: state.selectedObjective
      })
    });
    if (!resp.ok) throw new Error('Failed to generate tools');
    const data = await resp.json();
    state.tools = data.tools || [];
    renderDetailView();
    setStatus('Ready');
  } catch (err) {
    setError(err.message);
    setStatus('Error');
  }
}

function renderDetailView() {
  detailView.innerHTML = '';

  // Back button
  const backBtn = document.createElement('button');
  backBtn.className = 'back-btn';
  backBtn.textContent = '← Back to Objectives';
  backBtn.onclick = () => {
    state.selectedObjective = null;
    state.activeItem = null;
    renderObjectives();
  };
  detailView.appendChild(backBtn);

  // Selected objective summary
  const summary = document.createElement('div');
  summary.className = 'selected-obj';
  summary.innerHTML = `
    <h3>${state.selectedObjective.name}</h3>
    <p>${state.selectedObjective.description}</p>
  `;
  detailView.appendChild(summary);

  // If active item exists, show its detail
  if (state.activeItem) {
    renderActiveItemDetail();
  } else {
    // Show tabs and list
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    tabs.style.marginTop = '12px';

    const expertsTab = document.createElement('button');
    expertsTab.textContent = 'Experts';
    expertsTab.className = state.mode === 'experts' ? 'active' : '';
    expertsTab.onclick = () => {
      state.mode = 'experts';
      generateExperts();
    };

    const toolsTab = document.createElement('button');
    toolsTab.textContent = 'Tools';
    toolsTab.className = state.mode === 'tools' ? 'active' : '';
    toolsTab.onclick = () => {
      state.mode = 'tools';
      generateTools();
    };

    tabs.appendChild(expertsTab);
    tabs.appendChild(toolsTab);
    detailView.appendChild(tabs);

    const listContainer = document.createElement('div');
    listContainer.style.marginTop = '12px';

    if (state.mode === 'experts') {
      state.experts.forEach(expert => {
        const card = document.createElement('div');
        card.className = 'card expert-border';
        card.innerHTML = `<h3>${expert.name}</h3><p>${expert.description}</p>`;
        card.onclick = () => selectExpert(expert);
        listContainer.appendChild(card);
      });
    } else {
      state.tools.forEach(tool => {
        const card = document.createElement('div');
        card.className = 'card tool-border';
        card.innerHTML = `
          <h3>${tool.name}</h3>
          <p>${tool.description}</p>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <span style="font-size:9px;background:#f3f4f6;padding:2px 6px;border-radius:4px;">IN: ${tool.input_type}</span>
            <span style="font-size:9px;background:#f3f4f6;padding:2px 6px;border-radius:4px;">OUT: ${tool.output_type}</span>
          </div>
        `;
        card.onclick = () => selectTool(tool);
        listContainer.appendChild(card);
      });
    }
    detailView.appendChild(listContainer);
  }

  showView(detailView);
}

async function selectExpert(expert) {
  state.activeItem = { type: 'expert', data: expert, feedback: null };
  renderActiveItemDetail();

  try {
    setStatus('Getting expert feedback...');
    const resp = await fetch(`${API_BASE}/get_expert_feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: state.context,
        objective: state.selectedObjective,
        expert
      })
    });
    if (!resp.ok) throw new Error('Failed to get feedback');
    const data = await resp.json();
    state.activeItem.feedback = data.feedback;
    renderActiveItemDetail();
    setStatus('Ready');
  } catch (err) {
    setError(err.message);
    setStatus('Error');
  }
}

async function selectTool(tool) {
  state.activeItem = { type: 'tool', data: tool, code: null };
  renderActiveItemDetail();

  try {
    setStatus('Generating tool code...');
    const resp = await fetch(`${API_BASE}/generate_react_tool`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: state.context,
        tool
      })
    });
    if (!resp.ok) throw new Error('Failed to generate tool code');
    const data = await resp.json();
    state.activeItem.code = data.code;
    renderActiveItemDetail();
    setStatus('Ready');
  } catch (err) {
    setError(err.message);
    setStatus('Error');
  }
}

function renderActiveItemDetail() {
  // Clear previous detail view
  detailView.innerHTML = '';

  // Back button
  const backBtn = document.createElement('button');
  backBtn.className = 'back-btn';
  backBtn.textContent = '← Back';
  backBtn.onclick = () => {
    state.activeItem = null;
    renderDetailView();
  };
  detailView.appendChild(backBtn);

  const container = document.createElement('div');
  container.className = 'detail-view';
  container.style.marginTop = '8px';

  const header = document.createElement('div');
  header.className = 'detail-header';
  const title = document.createElement('h3');
  title.textContent = state.activeItem.data.name;
  header.appendChild(title);
  container.appendChild(header);

  const content = document.createElement('div');
  content.className = 'detail-content';

  if (state.activeItem.type === 'expert') {
    if (state.activeItem.feedback) {
      content.textContent = state.activeItem.feedback;
    } else {
      content.innerHTML = '<span class="loading">Writing feedback...</span>';
    }
  } else {
    // Generative React Tool
    if (state.activeItem.code) {
      const reactRoot = document.createElement('div');
      reactRoot.id = 'react-root';
      content.innerHTML = '';
      content.appendChild(reactRoot);

      try {
        renderReactTool(state.activeItem.code, state.context, reactRoot);
      } catch (err) {
        content.innerHTML = `<div class="error">Render Error: ${err.message}</div>`;
      }
    } else {
      content.innerHTML = '<span class="loading">Generating tool code...</span>';
    }
  }

  container.appendChild(content);
  detailView.appendChild(container);
  showView(detailView);
}

function renderReactTool(code, contextData, rootElement) {
  try {
    // 1. Compile JSX to JS using Babel
    const compiled = Babel.transform(code, { presets: ['react'] }).code;

    // 2. Wrap in a function to execute and get the component
    // We pass React and ReactDOM to ensure they are available
    const createComponent = new Function('React', 'ReactDOM', `
      ${compiled}
      return GenerativeTool;
    `);

    const GenerativeTool = createComponent(React, ReactDOM);

    // 3. Mount the component
    const root = ReactDOM.createRoot(rootElement);
    root.render(React.createElement(GenerativeTool, { data: contextData }));

  } catch (err) {
    console.error("React Render Error:", err);
    throw err;
  }
}

// Mark/Unmark page functionality
markBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'MARK_PAGE' }, (resp) => {
    if (resp && resp.count != null) {
      setStatus(`Labeled ${resp.count} elements`);
    }
  });
});

unmarkBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'UNMARK_PAGE' }, () => {
    setStatus('Labels cleared');
  });
});
