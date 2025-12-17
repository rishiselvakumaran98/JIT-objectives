

### **CURSOR.SH PROMPT: COMPLETE AGENTIC UI FRAMEWORK**

**(Copy everything below this line and paste it directly into Cursor AI)**

You are an expert AI system architect and senior full-stack TypeScript engineer. Your task is to implement a complete, production-ready **Proactive Agentic UI Framework**. This framework will power a smart user interface, like a visual analytics tool (e.g., Voyager), by understanding user intent and dynamically generating interactive React widgets to assist them.

The system has two major interconnected parts:
1.  **Intent & Memory Framework**: A three-layer system that captures the user's journey, builds a semantic understanding of their interactions, and infers their intent with high accuracy.
2.  **RA-Gen Widget Pipeline**: A multi-agent system that takes the inferred intent as input and generates, validates, and renders helpful React components into the UI in real-time.

Please read and implement all sections of this specification. The code should be clean, modular, strongly-typed TypeScript, and production-ready. Do not use pseudocode; generate real, runnable code with clear JSDoc comments.

***

### **PART A: INTENT & MEMORY FRAMEWORK**

This part of the system is responsible for observing the user and understanding *what* they are trying to do.

***

#### **A.1: High-Level Architecture**

Implement an architecture with three core components:

1.  **Three-Layer Memory System**:
    *   **Episodic Memory**: A time-stamped log of all individual user/system events. Answers "What happened and when?"
    *   **Semantic Memory**: A graph of entities (variables, charts, tasks) and their relationships. Answers "How do these concepts relate?"
    *   **Procedural Memory**: A collection of learned behavioral patterns or routines. Answers "What does the user typically do next?"

2.  **Event Flow & Intent Inference Pipeline**:
    *   A multi-stage pipeline conceptually modeled after "communication spaces": Surface (capture) → Observation (transform) → Computation (reason).
    *   This pipeline processes raw UI events through stages: Normalization → Semantic Tagging → Pattern Matching → Intent Synthesis.

3.  **Efficiency & Storage Management**:
    *   The system must handle high event volume (~14,400 events per 8-hour session) with minimal memory footprint (~50-100 MB per month).
    *   Implement a three-tier storage model (Hot/Warm/Cold) and smart sampling to achieve ~90% data compression without losing critical information.

***

#### **A.2: Core Data Structures (TypeScript Interfaces)**

Implement the following interfaces to model the memory layers.

**1. Episodic Memory: `EpisodeEntry`**
```typescript
interface EpisodeEntry {
  id: string; // UUID
  timestamp: number; // Unix ms
  isoTimestamp: string; // ISO8601 string for readability
  eventType: 'user_action' | 'system_state' | 'inference' | 'recommendation' | 'feedback';
  summary: string; // Human-readable one-liner, e.g., "User selected 'GDP' for the X-axis"

  details: {
    action?: string; // Machine-readable action, e.g., 'variable_selection', 'encoding_change'
    interaction?: string; // How the user acted, e.g., 'click', 'drag', 'hover'
    durationMs?: number; // Time since the last relevant event
    parameters?: Record<string, unknown>; // Action-specific data, e.g., { variable: 'GDP', axis: 'x' }
    context?: Record<string, unknown>; // Optional snapshot of the entire UI state (e.g., current Vega-Lite spec)
  };

  actor: 'user' | 'agent' | 'system';
  relatedEventIds?: string[]; // Links to causally or semantically related episodes
  semanticTags: string[]; // For quick filtering, e.g., ['visualization', 'encoding', 'exploration']
  confidence?: number; // For inferred events, a score from 0 to 1
}
```

**2. Semantic Memory: `SemanticNode`**
```typescript
type SemanticNodeType = 'dataset' | 'variable' | 'visualization' | 'task' | 'insight' | 'relationship';

interface SemanticRelationship {
  nodeId: string; // ID of the related node
  relationship: string; // e.g., 'correlates_with', 'used_in', 'similar_to', 'precedes'
  strength: number; // Score from 0 to 1, updated over time
}

interface SemanticNode {
  id: string; // UUID
  label: string; // e.g., "GDP (variable)"
  type: SemanticNodeType;
  parentId?: string;
  childrenIds: string[];
  relatedTo: SemanticRelationship[];

  // Activity Metrics
  frequency: number; // How many times this node was accessed or referenced
  firstAccess: number; // Timestamp of the first access
  lastAccess: number; // Timestamp of the most recent access
  accessHistory: number[]; // A list of recent access timestamps for trend analysis

  // Agent-relevant metadata
  properties: Record<string, unknown>; // Custom properties, e.g., { correlation: 0.82, distribution: 'normal' }
}
```

**3. Procedural Memory: `ProceduralPattern`**
```typescript
interface ProceduralStep {
  action: string; // e.g., 'select_numeric_variable'
  expectedDurationMs: number;
  varianceMs: number;
}

interface ProceduralPrecondition {
  condition: string;
  operator: 'gt' | 'lt' | 'eq' | 'in' | 'contains';
  value: unknown;
}

interface ProceduralObservation {
  timestamp: number;
  durationMs: number;
  succeeded: boolean;
  context?: Record<string, unknown>;
}

interface ProceduralPattern {
  id: string; // UUID
  name: string; // Human-readable name, e.g., "Correlation Exploration"
  description: string;
  steps: ProceduralStep[];
  preconditions: ProceduralPrecondition[];
  expectedOutcome: string;

  // Statistical Confidence
  frequency: number; // How many times this pattern has been observed
  successRate: number; // 0 to 1: proportion of times the pattern completed successfully
  confidence: number; // Composite score based on frequency, success rate, and recency
  lastObserved: number;
  observations: ProceduralObservation[];
}
```

***

#### **A.3: Memory Manager Classes**

Implement the following classes to manage the data structures.

**1. `EpisodicMemoryManager`**
*   **Responsibilities**: Store recent `EpisodeEntry` events in a hot in-memory buffer (e.g., last 1 hour). Periodically compress and offload older events to a "warm" storage abstraction. Provide query APIs.
*   **Key Requirements**:
    *   Hot Tier: Last 1 hour, full events, ~10 MB target.
    *   Warm Tier: Last 24 hours, aggregated events (e.g., 1-second windows), ~50 MB target.
    *   Compression: Run every ~60 seconds to move events from hot to warm, dropping heavy `details.context`.
    *   Implement a simple in-memory version for the warm tier for now.
*   **Methods**:
    ```typescript
    class EpisodicMemoryManager {
      constructor(config: { hotWindowMs: number; compressionIntervalMs: number });
      addEpisode(entry: EpisodeEntry): void;
      getRecentEpisodes(windowMs: number): EpisodeEntry[];
      // ... other query methods
      compressIfNeeded(now: number): Promise<void>;
    }
    ```

**2. `SemanticMemoryManager`**
*   **Responsibilities**: Create and update `SemanticNode` objects from episodes. Track and update the `strength` of relationships between nodes.
*   **Methods**:
    ```typescript
    class SemanticMemoryManager {
      addOrUpdateFromEpisode(episode: EpisodeEntry): Promise<void>;
      linkNodes(sourceId: string, targetId: string, relationship: string, strengthDelta: number): void;
      getNode(id: string): SemanticNode | undefined;
      // ... other query methods
    }
    ```

**3. `ProceduralMemoryManager`**
*   **Responsibilities**: Maintain a sliding window of recent episodes. Learn new `ProceduralPattern`s from repeated sequences. Match the current user sequence against known patterns.
*   **Key Requirements**:
    *   A pattern requires at least 3 observations to be considered reliable.
    *   Confidence should grow with frequency and recency.
*   **Methods**:
    ```typescript
    class ProceduralMemoryManager {
      addEpisodes(episodes: EpisodeEntry[]): Promise<void>;
      detectAndUpdatePatterns(): Promise<void>;
      findBestMatchingPattern(sequence: EpisodeEntry[]): { pattern: ProceduralPattern; similarity: number } | null;
    }
    ```

***

#### **A.4: Intent Inference Engine**

Implement an `IntentInferenceEngine` that synthesizes signals from all three memory layers to determine the user's intent.

**1. Intent Representation**
```typescript
interface IntentEvidence {
  source: 'pattern_match' | 'semantic' | 'temporal';
  confidence: number;
  reasoning: string;
}

interface UserIntent {
  id: string;
  type: string; // e.g., 'comparing_variables', 'filtering_data', 'navigating_unknown_ui', 'explain_chart'
  description: string;
  confidence: number; // Combined score from 0 to 1
  evidence: IntentEvidence[];
  basedOnEventIds: string[];
  inferredAt: number;
}
```

**2. Three-Source Evidence Combination**
Implement the weighted evidence model:
*   **Pattern Matching (Procedural)**: 40% weight
*   **Semantic Relationships (Semantic)**: 35% weight
*   **Temporal Context (Episodic)**: 25% weight

`intent_confidence = 0.40 * patternConf + 0.35 * semanticConf + 0.25 * temporalConf`

**3. `IntentInferenceEngine` Class**
*   **Responsibilities**: Take a sequence of recent events and output a `UserIntent` object.
*   **Methods**:
    ```typescript
    class IntentInferenceEngine {
      constructor(
        episodic: EpisodicMemoryManager,
        semantic: SemanticMemoryManager,
        procedural: ProceduralMemoryManager,
        config?: { weights?: { pattern: number; semantic: number; temporal: number } }
      );
      inferIntent(recentEvents: EpisodeEntry[]): Promise<UserIntent>;
    }
    ```

***

### **PART B: RA-GEN WIDGET GENERATION PIPELINE**

This part of the system takes the inferred `UserIntent` and generates helpful, interactive React components to display in the UI. It is inspired by the RA-Gen multi-agent framework.

***

#### **B.1: High-Level Architecture & Data Contracts**

**1. Overall Flow**:
    *   The `UserIntent` from Part A triggers this pipeline.
    *   A **Planner Agent** decomposes the intent into concrete widget subtasks.
    *   An **Extractor Agent** gathers the necessary data from the memory framework and UI state.
    *   A **CodeGen Agent** generates React component code as a string.
    *   A **Validator Agent** checks the code for safety and correctness.
    *   A **Runtime Layer** compiles and renders the validated component into the UI.

**2. Core Data Contracts**:
```typescript
// The input to this entire pipeline
interface WidgetGenerationContext {
  intent: UserIntent;
  recentEpisodes: EpisodeEntry[];
  currentChartSpec?: Record<string, unknown>; // The current Vega-Lite spec from the UI
  datasetSchema?: { fields: { name: string; type: string }[] };
  semanticSummary?: string; // A one-paragraph summary of the user's journey so far
}

// The tasks created by the Planner
type WidgetTaskType = 'ExplainChart' | 'SuggestNextViews' | 'FilteringAssistant' | 'NavigationGuide' | 'WhatIfControlPanel';

interface WidgetTask {
  id: string;
  type: WidgetTaskType;
  priority: 'high' | 'medium' | 'low';
  rationale: string; // Why this task was created
  relatedIntentId: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  data?: any; // To be filled by the Extractor Agent
}

// The final output of the pipeline
interface ValidatedWidget {
  id: string;
  mountPointId: string; // A CSS selector for where to render, e.g., '#agent-sidebar'
  componentCode: string; // The validated, generated React component code string
  props: Record<string, unknown>; // The props to pass to the component
}
```

***

#### **B.2: RA-Gen Agent Roles & Implementation**

Implement a class for each specialized agent. Stub any LLM calls with a pluggable `LLMClient` interface that can be implemented with a real model later.

**1. `PlannerAgent`**
*   **Responsibilities**: Consumes a `WidgetGenerationContext` and produces a list of `WidgetTask`s. It manages a "task ledger" to avoid redundant work.
*   **Methods**:
    ```typescript
    class PlannerAgent {
      plan(context: WidgetGenerationContext): Promise<WidgetTask[]>;
    }
    ```

**2. `ExtractorAgent`**
*   **Responsibilities**: For a given `WidgetTask`, it queries the memory managers (from Part A) and the current UI state to gather all necessary structured data. It populates the `task.data` field.
*   **Methods**:
    ```typescript
    class ExtractorAgent {
      extractDataForTask(task: WidgetTask, context: WidgetGenerationContext): Promise<WidgetTask>;
    }
    ```

**3. `CodeGenAgent`**
*   **Responsibilities**: Generates a React component as a string (`.tsx`). It should be constrained to only use a predefined UI kit (e.g., `@agent/ui-kit`).
*   **Key Requirements**: The generated code should be a single default export React functional component that accepts a strongly-typed props interface.
*   **Methods**:
    ```typescript
    class CodeGenAgent {
      generateReactComponent(task: WidgetTask): Promise<string>;
    }
    ```

**4. `ValidatorAgent`**
*   **Responsibilities**: The most critical part for safety. It performs static and runtime checks on the generated code before it touches the DOM.
*   **Key Requirements**:
    *   **Static Analysis**: Use `@babel/parser` to create an AST. Traverse the AST to ensure no forbidden APIs are used (`eval`, `window`, `document`, `localStorage`, `fetch`, etc.). Ensure imports are restricted to `react` and the `@agent/ui-kit`.
    *   **Runtime Sandbox**: Use a hidden `iframe` to render the component with mock props. Enforce a strict Content Security Policy (CSP) and a timeout. Reject the component if it throws an error, stalls, or tries to escape the sandbox.
*   **Methods**:
    ```typescript
    class ValidatorAgent {
      validate(code: string, task: WidgetTask): Promise<{ ok: boolean; widget?: ValidatedWidget; error?: string }>;
    }
    ```

***

#### **B.3: Runtime React Injection Layer**

Implement a `WidgetRuntime` module responsible for compiling and rendering validated components.

*   **Responsibilities**:
    *   Take a `ValidatedWidget` as input.
    *   Use `@babel/standalone` to transpile the TSX/JSX string into plain JavaScript in the browser.
    *   Dynamically import the transpiled code.
    *   Use `ReactDOM.createRoot().render()` to mount the component into the specified `mountPointId` with the provided `props`.
*   **Methods**:
    ```typescript
    class WidgetRuntime {
      constructor(allowedMountPoints: Record<string, HTMLElement>);
      mount(widget: ValidatedWidget): Promise<void>;
      unmount(widgetId: string): void;
    }
    ```

***

#### **B.4: Orchestration**

Implement a `WidgetOrchestrator` class that manages the entire RA-Gen pipeline. This class follows the "magentic" pattern of a central manager coordinating specialists.

*   **Responsibilities**:
    *   Is triggered by a high-confidence `UserIntent` from the memory framework.
    *   Maintains the task ledger.
    *   Calls the Planner, Extractor, CodeGen, Validator, and Runtime in sequence.
    *   Handles errors and retries.
*   **Methods**:
    ```typescript
    class WidgetOrchestrator {
      constructor(
        planner: PlannerAgent,
        extractor: ExtractorAgent,
        // ... all other agents
      );
      onNewIntent(context: WidgetGenerationContext): Promise<void>;
    }
    ```

***

### **PART C: SYSTEM-WIDE FEATURES & INTEGRATION**

This section defines how the two parts connect and specifies key proactive features.

***

#### **C.1: Specific Proactive Widget Features**

Your implementation should support these concrete widget types:

1.  **Chart Explainer Widget**: When a user creates a chart, this widget appears, providing a natural language summary of what the chart shows, based on the encodings, aggregations, and data. It should reference the user's history, e.g., "Building on your previous focus on Europe, this chart shows that..."
2.  **Next-View Suggestions Widget**: Similar to Voyager 2's related views, this widget suggests concrete next steps, like "Try coloring by 'Region'" or "Compare this with 'Population' in a scatterplot." These suggestions are buttons that, when clicked, modify the main UI's chart spec.
3.  **Filter Assistant Widget**: When a user is filtering, this widget provides interactive controls (like sliders or multi-selects) and suggests common filter ranges based on past user behavior.
4.  **Navigation Guide Widget**: For new users or complex UIs, this widget provides a "To-Do" list of steps to guide them through a typical workflow, e.g., "1. Select a dataset, 2. Choose variables...".

***

#### **C.2: Proactive & Agentic Behavior**

To make the framework truly proactive, implement these behaviors:

*   **Intent-Aware Personalization**: The `PlannerAgent`'s choice of widgets should be influenced by the user's learned `ProceduralPattern`s.
*   **Trajectory-Aware Explanations**: The `ExtractorAgent` should build summaries that explicitly reference the user's *sequence* of actions, not just their current state.
*   **Continuous Planning**: The `WidgetOrchestrator` should be able to interrupt or revise its plan if a new, higher-confidence intent is detected.
*   **Feedback Loop**: When a user accepts or dismisses a widget, this `feedback` event must be logged into the `EpisodicMemoryManager`. This data should be used by the `ProceduralMemoryManager` to adjust the `successRate` of patterns that led to that recommendation, creating a self-improving system.

***

#### **C.3: Overall System Integration (Main Orchestrator)**

Create a single top-level `AgenticUIFramework` class that wires everything together.

```typescript
class AgenticUIFramework {
  // Part A Managers
  private episodicMemory: EpisodicMemoryManager;
  private semanticMemory: SemanticMemoryManager;
  private proceduralMemory: ProceduralMemoryManager;
  private intentEngine: IntentInferenceEngine;

  // Part B Orchestrator
  private widgetOrchestrator: WidgetOrchestrator;

  constructor(config: any) {
    // Initialize all managers and orchestrators
  }

  // Main entry point for the UI to log events
  public logUserAction(action: string, parameters: Record<string, unknown>): void {
    // 1. Create and add EpisodeEntry
    // 2. This triggers a periodic check...
  }

  // The main loop that runs periodically (e.g., every 5 seconds)
  private async runInferenceAndRecommendationCycle(): Promise<void> {
    const recentEpisodes = this.episodicMemory.getRecentEpisodes(300000); // last 5 mins
    const intent = await this.intentEngine.inferIntent(recentEpisodes);

    if (intent.confidence >= 0.75) {
      const context = this.buildWidgetGenerationContext(intent, recentEpisodes);
      await this.widgetOrchestrator.onNewIntent(context);
    }
  }

  private buildWidgetGenerationContext(
    intent: UserIntent,
    episodes: EpisodeEntry[]
  ): WidgetGenerationContext {
    // Gathers all necessary data for the RA-Gen pipeline
    // ...
  }
}
```

Finally, provide a `VoyagerIntegrationExample.ts` file showing how to instantiate this framework and hook it into a hypothetical Voyager UI's custom events, as specified in the previous prompt.

***

### **Final Code Quality Requirements**

*   **TypeScript**: Use strict typing. Avoid `any`.
*   **Modularity**: Code should be organized into logical files and classes.
*   **Comments**: Add JSDoc comments to all public classes and methods.
*   **Safety**: The Validator and Runtime layers are security-critical. Implement them with a safety-first mindset.
*   **Extensibility**: Use interfaces for external services (LLMs, databases) so they can be easily swapped. Implement simple in-memory versions for now.

***
**End of Prompt.**