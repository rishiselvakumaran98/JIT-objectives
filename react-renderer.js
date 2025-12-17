/**
 * React Widget Renderer - Runs in page context
 * This file is injected into the page to render React widgets
 * It reads configuration from DOM data attributes
 */

(function() {
  'use strict';
  
  // Listen for render requests from content script via custom events
  document.addEventListener('RENDER_REACT_WIDGET', function(event) {
    const { mountId, widgetType, props, renderToken } = event.detail || {};

    const maxFrames = 10; // retry across a few frames
    let frames = 0;

    function attemptRender() {
      try {
        const mountPoint = document.getElementById(mountId);
        if (!mountPoint) {
          if (frames++ < maxFrames) {
            return requestAnimationFrame(attemptRender);
          }
          console.error('[ReactRenderer] Mount point not found:', mountId);
          return;
        }

        // Ignore stale events: mountPoint belongs to a newer render
        if (renderToken != null) {
          const currentToken = mountPoint.getAttribute('data-jit-render-token');
          if (currentToken && String(currentToken) !== String(renderToken)) {
            console.log('[ReactRenderer] Ignoring stale render event (token mismatch)');
            return;
          }
        }

        if (typeof React === 'undefined' || typeof ReactDOM === 'undefined') {
          console.error('[ReactRenderer] React not available in page context');
          mountPoint.innerHTML = '<div style="padding:20px;color:#e74c3c;">React not loaded</div>';
          mountPoint.setAttribute('data-render-status', 'error');
          return;
        }

        if (typeof WidgetTemplates === 'undefined') {
          console.error('[ReactRenderer] WidgetTemplates not available');
          mountPoint.innerHTML = '<div style="padding:20px;color:#e74c3c;">Widget templates not loaded</div>';
          mountPoint.setAttribute('data-render-status', 'error');
          return;
        }

        const componentMap = {
          timeline: WidgetTemplates.Timeline,
          map: WidgetTemplates.Map,
          summary: WidgetTemplates.Summary,
          datatable: WidgetTemplates.DataTable || WidgetTemplates.Summary,
          chart: WidgetTemplates.Chart || WidgetTemplates.Summary,
          qa: WidgetTemplates.Summary
        };

        const Component = componentMap[widgetType];
        if (!Component) {
          throw new Error('No template found for: ' + widgetType);
        }

        const element = React.createElement(Component, { data: props });
        const root = ReactDOM.createRoot(mountPoint);
        root.render(element);

        console.log('[ReactRenderer] Widget rendered successfully:', widgetType);
        mountPoint.setAttribute('data-render-status', 'success');
      } catch (error) {
        console.error('[ReactRenderer] Failed to render:', error);
        const mountPoint = document.getElementById(mountId);
        if (mountPoint) {
          mountPoint.innerHTML = '<div style="padding:20px;color:#e74c3c;">Render error: ' + error.message + '</div>';
          mountPoint.setAttribute('data-render-status', 'error');
        }
      }
    }

    attemptRender();
  });
  
  // Signal that renderer is ready
  window.postMessage({ type: 'REACT_RENDERER_READY' }, '*');
  console.log('[ReactRenderer] Ready and listening for render requests');
})();
