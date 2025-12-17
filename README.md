# DevTools JIT Objectives DOM Marker

Chrome DevTools extension combining:
- TaxyAI-style DevTools panel UI
- **Agentic UI backend integration** for JIT routing + widget generation (timeline, key facts, charts, tables)
- GPT-4V-Act enhanced actionable element labeling with multi-rect detection

## Features
### Agentic UI Backend (router + widgets)
1. **🔮 JIT Router**: Passively captures page context (screenshot + text) and calls the Agentic UI backend (`/router`) to infer intent and propose widgets
2. **🧩 Widget Injection**: Renders widgets like timeline, key facts, charts, and tables from backend responses (`/widget/generate` / `/widget/generate-specific`)
3. **🏷️ Mark Page**: Enhanced DOM labeling with multi-rect support, center-point validation, and random HSL colors
4. **Action History**: Track routing decisions, widget injections, and labeling operations

### Legacy Poppins Flow (experts + tools)
1. **🔮 Induce Objectives (legacy)**: Calls the older Poppins-style `/induce` endpoint to generate JIT objectives
2. **👥 Expert Generation (legacy)**: Objective → AI-generated expert personas with feedback
3. **🛠️ Tool Generation (legacy)**: Objective → tool concepts → generated HTML tools

## Prerequisites

### 1. Clone Agentic UI Backend
```bash
git clone https://github.com/rishiselvakumaran98/agentic-ui-backend.git
cd agentic-ui-backend
```

### 2. Set Up Agentic UI Backend
```bash
# Install dependencies
npm install

# Configure OpenAI API key
echo "OPENAI_API_KEY=your_api_key_here" > .env

# (Optional) Choose a different port (default is 8000)
# echo "PORT=8000" >> .env

# Build TypeScript
npm run build
```

### 3. Start Agentic UI Backend Server
```bash
# From the agentic-ui-backend directory
npm start
```

The server will run at `http://localhost:8000` by default. Keep this terminal running.

> Running “client + server” together: the extension is the client (runs in Chrome), and the backend is the server (runs in your terminal). You run them side-by-side:
> - Terminal A: `npm start` (backend)
> - Chrome: load the `devtools-jit-dom` extension (client)
>
> If you change the backend port, update `API_BASE` in `devtools-jit-dom/panel.js` and `devtools-jit-dom/background.js`.

## Install Extension

1. Open Chrome → `chrome://extensions`
2. Enable **Developer Mode** (toggle in top-right)
3. Click **Load Unpacked** → select the `devtools-jit-dom` folder
4. Open DevTools (F12) → find the **"JIT Objectives"** tab

## Usage

### Generate Objectives
1. Navigate to any webpage you want to interact with
2. Open DevTools → **JIT Objectives** tab
3. Click **🔮 Induce Objectives from Page Context**
   - Extension captures screenshot + page text
    - Sends to Agentic UI Backend at `http://localhost:8000/induce`
    - Displays an inferred objective (compatibility response)

### Work with Experts
1. Click any objective card
2. View the **Experts** tab (auto-selected)
3. Click an expert card to see their detailed feedback
4. Use expert insights to understand the objective better

### Work with Tools
1. After selecting an objective, click the **Tools** tab
2. Click a tool card to generate interactive HTML
3. Tool appears in iframe below for immediate use

### Mark Page Elements
- Click **🏷️ Mark Page** to overlay colored labels on actionable elements
- Each element gets a unique color and numeric ID
- Click **✖️ Unmark** to clear all labels

## Architecture

### Frontend (DevTools Extension)
- **`devtools.js`**: Registers the DevTools panel
- **`panel.html`**: Multi-view UI (Induce → Objectives → Experts/Tools → Detail)
- **`panel.js`**: State management, API calls to Poppins backend, view rendering
- **`content.js`**: Enhanced DOM labeling with GPT-4V-Act multi-rect detection
- **`background.js`**: Message routing between panel and content script

### Backend Integration (Agentic UI Backend)
- **POST `/router`**: Context → intent + proactive widget decisions
- **POST `/induce`**: Context → objectives (compatibility endpoint used by the DevTools panel)
- **POST `/widget/generate`**: Generate widgets from inferred intent
- **POST `/widget/generate-specific`**: Generate a specific widget type (timeline/map/summary/chart/datatable)
- **POST `/state`**: Update current UI state
- **POST `/feedback`**: Log feedback

> Note: The DevTools panel currently still contains legacy “experts/tools” calls (`/generate_experts`, `/generate_tool_design`, `/generate_tool_code`, `/get_expert_feedback`). Those endpoints are not provided by `agentic-ui-backend`.

### Enhanced Features
- **Multi-rect detection**: Handles elements spanning multiple lines (links, text)
- **Center-point validation**: Filters out occluded/hidden elements
- **Random HSL colors**: Each element gets distinct coloring for easy identification
- **Iframe tool rendering**: Execute generated tools safely in sandboxed environment

## Troubleshooting

### Backend Connection Errors
- Ensure Agentic UI Backend is running: `npm start`
- Check `http://localhost:8000/health` to verify server is accessible
- Verify OpenAI API key is set in `agentic-ui-backend/.env`

### No Objectives Generated
- Check browser console (F12 → Console) for errors
- Verify screenshot capture permissions
- Check backend logs for API errors

### Mark Page Not Working
- Reload the extension: `chrome://extensions` → reload icon
- Refresh the webpage you're trying to label
- Check console for content script errors

## Development

### Modify Poppins Integration
Edit `panel.js` to customize:
- API endpoint URLs (change from `http://localhost:8000`)
- Context capture settings (screenshot quality, text length)
- Rendering logic for objectives/experts/tools

### Enhance DOM Labeling
Edit `content.js` to adjust:
- `actionable()` function: Add/remove element types
- Color generation: Modify `randomHSL()` function
- Overlay styling: Change border styles, label positioning

### Custom Prompts
Modify Poppins backend prompts in `backend/prompts.py`:
- `OBJECTIVE_INDUCTION_PROMPT`: How objectives are generated
- `EXPERT_GENERATION_PROMPT`: Expert persona creation
- `TOOL_DESIGN_PROMPT`: Tool concept generation

## JIT Objective Router
The **JIT Objective Router** is an intelligent background agent that passively monitors user activity to infer their "Just-In-Time" objectives and automatically provide assistance.

### How it Works
1.  **Passive Monitoring**: The extension watches for:
    *   **URL Changes**: When you navigate to a new page.
    *   **Idleness**: When you stop interacting for 5 seconds (mouse/scroll stop).
2.  **Context Capture**: It captures a screenshot and the visible text of the page.
3.  **Objective Inference**: The Poppins backend (`/router`) analyzes the context to determine your goal.
4.  **Adaptive Modality**: It selects one of 4 output modalities to help you:
    *   **HIGHLIGHT_ELEMENT**: Draws a pulsating red border around a specific element (e.g., "Search bar").
    *   **SHOW_ASSISTANCE**: Displays a text overlay with a summary or explanation.
    *   **INJECT_WIDGET**: Injects a custom HTML/JS widget (e.g., "Data Extractor" for charts).
    *   **EXECUTE_ACTIONS**: Automatically performs clicks or typing (e.g., "Fill form").

### Technical Architecture
*   **Debugger API Execution**: To bypass strict Content Security Policies (CSP) that block inline scripts, the extension uses the `chrome.debugger` API.
    *   Widgets send their code to the background script.
    *   The background script attaches the debugger and executes the code in the page context via `Runtime.evaluate`.
*   **Shadow DOM Traversal**: The router uses a `deepQuerySelector` to find elements inside Shadow DOMs (common in modern apps like Voyager).
*   **Vega/Vega-Lite Support**: Specialized logic detects Vega visualizations to extract raw data directly from the `__vega__` property.

### Verification Steps

#### 1. Test Passive Trigger (Idleness)
1.  Open any webpage (e.g., a news article or a complex dashboard).
2.  Stop moving your mouse and typing for **5 seconds**.
3.  Open the browser console (F12 -> Console) to see logs:
    *   You should see: `Idle detected... triggering Router...`
    *   Then: `Router Decision: { objective: "...", modality: "..." }`

#### 2. Test Output Modalities
Since the router uses GPT-4o to decide, you can try to "force" specific modalities by simulating different contexts:

**Modality A: Highlight Element ("Navigation")**
*   **Context**: Go to a search page (e.g., Google) and stare at the search bar.
*   **Expected Result**: The router should infer you want to search.
*   **Visual**: A red pulsating border should appear around the search bar.

**Modality B: Show Assistance ("Understanding")**
*   **Context**: Go to a dense text page (e.g., a Terms of Service or Wikipedia article).
*   **Expected Result**: The router should infer you are reading/understanding.
*   **Visual**: A "JIT Assistance" overlay should appear in the top-right with a summary.

**Modality C: Inject Widget ("Generative Tool")**
*   **Context**: Go to a page with a static image of a chart or table (or use Voyager).
*   **Expected Result**: The router might infer you want to extract data.
*   **Visual**: A custom HTML widget (e.g., a data extractor or calculator) should appear in the bottom-right.

**Modality D: Execute Actions ("Automation")**
*   **Context**: Go to a simple form (e.g., a contact form).
*   **Expected Result**: The router might infer you want to fill it.
*   **Visual**: You should see the form fields being filled automatically.

## Troubleshooting
### JIT Router Not Triggering
*   Ensure the backend is running (`uvicorn main:app --reload`).
*   Check if you are "idle" (stop moving mouse for 5s).
*   Check the console for `[Background] URL changed...` or `[Content Script] Idle detected`.

### Widget Script Errors
*   If a widget fails to run, check the console for `[Content Script] Script exception`.
*   Ensure the **"Started debugging this browser"** banner is visible (required for script execution).

## License
MIT
