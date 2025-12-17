/**
 * Pre-built Widget Component Templates
 * These are defined in the extension context to avoid CSP eval restrictions
 * 
 * NOTE: These templates use React dynamically, so React must be loaded first
 */

const WidgetTemplates = {
  /**
   * Timeline Widget Component
   */
  Timeline: ({ data }) => {
    // Ensure React is available
    if (typeof React === 'undefined' || !React) {
      console.error('[WidgetTemplates] React is not loaded yet');
      return null;
    }
    
    const events = (data && data.events) ? data.events : [];
    const [expandedIndex, setExpandedIndex] = React.useState(null);

    function ordinal(n) {
      const num = Number(n);
      if (!Number.isFinite(num)) return String(n);
      const mod100 = num % 100;
      if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
      switch (num % 10) {
        case 1: return `${num}st`;
        case 2: return `${num}nd`;
        case 3: return `${num}rd`;
        default: return `${num}th`;
      }
    }

    function formatTimelineDate(raw) {
      if (raw == null) return '';
      const s = String(raw).trim();
      if (!s) return '';

      // If the model already emitted something descriptive, keep it.
      if (/century/i.test(s)) return s;
      if (/\b(BCE|BC|CE|AD)\b/i.test(s)) return s;
      if (/^pre\s*[-–]?\s*\d+/i.test(s) || /^post\s*[-–]?\s*\d+/i.test(s)) return s;

      // Normalize hyphen vs en dash.
      const range = s.match(/^(\d{1,4})\s*[-–]\s*(\d{1,4})$/);
      if (range) {
        const a = Number(range[1]);
        const b = Number(range[2]);
        // Small numbers are usually centuries in this dataset.
        if (a >= 1 && a <= 30 && b >= 1 && b <= 30) return `${ordinal(a)}–${ordinal(b)} century`;
        return `${range[1]}–${range[2]} AD`;
      }

      // Bare integer
      if (/^\d+$/.test(s)) {
        const n = Number(s);
        if (n >= 1 && n <= 30) return `${ordinal(n)} century`;
        if (n >= 100) return `${n} AD`;
        // Fallback for ambiguous small years
        return `${n} AD`;
      }

      return s;
    }

    const styles = {
      container: {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        padding: '20px',
        maxHeight: '500px',
        overflowY: 'auto',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        borderRadius: '12px',
        color: '#fff'
      },
      header: {
        fontSize: '18px',
        fontWeight: 'bold',
        marginBottom: '20px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      },
      timeline: {
        position: 'relative',
        paddingLeft: '30px'
      },
      line: {
        position: 'absolute',
        left: '10px',
        top: '0',
        bottom: '0',
        width: '2px',
        background: 'rgba(255,255,255,0.3)'
      },
      event: {
        position: 'relative',
        marginBottom: '20px',
        cursor: 'pointer',
        transition: 'transform 0.2s'
      },
      dot: {
        position: 'absolute',
        left: '-24px',
        top: '4px',
        width: '12px',
        height: '12px',
        borderRadius: '50%',
        background: '#fff',
        border: '2px solid #667eea'
      },
      date: {
        fontSize: '12px',
        opacity: '0.8',
        marginBottom: '4px'
      },
      title: {
        fontSize: '14px',
        fontWeight: '600',
        marginBottom: '4px'
      },
      description: {
        fontSize: '12px',
        opacity: '0.9',
        lineHeight: '1.4'
      },
      empty: {
        textAlign: 'center',
        padding: '40px 20px',
        opacity: '0.7'
      }
    };

    if (events.length === 0) {
      return React.createElement('div', { style: styles.container },
        React.createElement('div', { style: styles.header }, '📅 Timeline'),
        React.createElement('div', { style: styles.empty }, 'No timeline events found')
      );
    }

    return React.createElement('div', { style: styles.container },
      React.createElement('div', { style: styles.header }, '📅 Timeline'),
      React.createElement('div', { style: styles.timeline },
        React.createElement('div', { style: styles.line }),
        events.map((event, index) =>
          React.createElement('div', {
            key: index,
            style: {
              ...styles.event,
              transform: expandedIndex === index ? 'scale(1.02)' : 'scale(1)'
            },
            onClick: () => setExpandedIndex(expandedIndex === index ? null : index)
          },
            React.createElement('div', {
              style: {
                ...styles.dot,
                background: event.type === 'milestone' ? '#ffd700' : '#fff'
              }
            }),
            React.createElement('div', { style: styles.date }, formatTimelineDate(event.date)),
            React.createElement('div', { style: styles.title }, event.title),
            (expandedIndex === index || (event.description && event.description.length < 80)) &&
              React.createElement('div', { style: styles.description }, event.description)
          )
        )
      )
    );
  },

  /**
   * Map Widget Component
   */
  Map: ({ data }) => {
    // Ensure React is available
    if (typeof React === 'undefined' || !React) {
      console.error('[WidgetTemplates] React is not loaded yet');
      return null;
    }
    
    const locations = (data && data.locations) ? data.locations : [];
    const [selectedIndex, setSelectedIndex] = React.useState(null);

    const styles = {
      container: {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        padding: '20px',
        maxHeight: '500px',
        overflowY: 'auto',
        background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
        borderRadius: '12px',
        color: '#fff'
      },
      header: {
        fontSize: '18px',
        fontWeight: 'bold',
        marginBottom: '20px'
      },
      grid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
        gap: '12px'
      },
      card: {
        padding: '12px',
        background: 'rgba(255,255,255,0.1)',
        borderRadius: '8px',
        cursor: 'pointer',
        transition: 'all 0.2s'
      },
      cardSelected: {
        background: 'rgba(255,255,255,0.3)',
        transform: 'scale(1.05)'
      }
    };

    return React.createElement('div', { style: styles.container },
      React.createElement('div', { style: styles.header }, '🗺️ Locations'),
      React.createElement('div', { style: styles.grid },
        locations.map((loc, index) =>
          React.createElement('div', {
            key: index,
            style: {
              ...styles.card,
              ...(selectedIndex === index ? styles.cardSelected : {})
            },
            onClick: () => setSelectedIndex(selectedIndex === index ? null : index)
          }, loc.name)
        )
      )
    );
  },

  /**
   * Summary Widget Component
   */
  Summary: ({ data }) => {
    // Ensure React is available
    if (typeof React === 'undefined' || !React) {
      console.error('[WidgetTemplates] React is not loaded yet');
      return null;
    }

    const summaryText = (data && (data.description || data.text))
      ? (data.description || data.text)
      : 'No summary available';
    const keyFacts = (data && Array.isArray(data.keyFacts)) ? data.keyFacts : [];

    function formatKeyFact(fact) {
      if (fact == null) return '';
      if (typeof fact === 'string' || typeof fact === 'number' || typeof fact === 'boolean') {
        return String(fact);
      }
      if (typeof fact === 'object') {
        const label = fact.label ?? fact.title ?? fact.name ?? fact.key;
        const value = fact.value ?? fact.text ?? fact.fact ?? fact.description;
        if (label != null && value != null) return `${String(label)}: ${String(value)}`;
        if (value != null) return String(value);
        if (label != null) return String(label);
        try {
          return JSON.stringify(fact);
        } catch {
          return String(fact);
        }
      }
      return String(fact);
    }

    const styles = {
      container: {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        padding: '20px',
        maxHeight: '400px',
        overflowY: 'auto',
        background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
        borderRadius: '12px',
        color: '#fff'
      },
      header: {
        fontSize: '18px',
        fontWeight: 'bold',
        marginBottom: '12px'
      },
      text: {
        fontSize: '14px',
        lineHeight: '1.6',
        opacity: '0.95'
      }
    };

    return React.createElement('div', { style: styles.container },
      React.createElement('div', { style: styles.header }, '📝 Summary'),
      React.createElement('div', { style: styles.text }, summaryText),
      (keyFacts.length > 0
        ? React.createElement('div', {
          style: {
            marginTop: '14px',
            paddingTop: '12px',
            borderTop: '1px solid rgba(255,255,255,0.35)'
          }
        }, [
          React.createElement('div', {
            key: 'kf-header',
            style: { fontWeight: 'bold', marginBottom: '8px' }
          }, 'Key facts'),
          React.createElement('ul', {
            key: 'kf-list',
            style: { margin: '0', paddingLeft: '18px', lineHeight: '1.6', opacity: '0.95' }
          }, keyFacts.map((fact, idx) =>
            React.createElement('li', { key: idx }, formatKeyFact(fact))
          ))
        ])
        : null)
    );
  },

  /**
   * Chart Widget Component
   * Renders extracted chart data (labels + datasets) as a small interactive SVG chart.
   */
  Chart: ({ data }) => {
    if (typeof React === 'undefined' || !React) {
      console.error('[WidgetTemplates] React is not loaded yet');
      return null;
    }

    const title = data?.title || 'Chart';
    const chartType = data?.type || 'line';
    const labels = Array.isArray(data?.labels) ? data.labels : [];
    const datasets = Array.isArray(data?.datasets) ? data.datasets : [];
    const description = data?.description || data?.text || '';
    const keyFacts = Array.isArray(data?.keyFacts) ? data.keyFacts : [];

    const [hoverIndex, setHoverIndex] = React.useState(null);

    // Pick the first dataset for rendering (keeps UI minimal)
    const series = datasets[0]?.data && Array.isArray(datasets[0].data) ? datasets[0].data : [];
    const seriesLabel = datasets[0]?.label || '';

    const width = 360;
    const height = 160;
    const pad = 24;
    const n = Math.min(labels.length, series.length);

    function safeNum(x) {
      const v = Number(x);
      return Number.isFinite(v) ? v : 0;
    }

    function formatKeyFact(fact) {
      if (fact == null) return '';
      if (typeof fact === 'string' || typeof fact === 'number' || typeof fact === 'boolean') return String(fact);
      if (typeof fact === 'object') {
        const label = fact.label ?? fact.title ?? fact.name ?? fact.key;
        const value = fact.value ?? fact.text ?? fact.fact ?? fact.description;
        if (label != null && value != null) return `${String(label)}: ${String(value)}`;
        if (value != null) return String(value);
        if (label != null) return String(label);
      }
      return String(fact);
    }

    const values = series.slice(0, n).map(safeNum);
    const minV = values.length ? Math.min(...values) : 0;
    const maxV = values.length ? Math.max(...values) : 1;
    const span = maxV - minV || 1;

    function x(i) {
      if (n <= 1) return pad;
      return pad + (i * (width - pad * 2)) / (n - 1);
    }

    function y(v) {
      return height - pad - ((v - minV) * (height - pad * 2)) / span;
    }

    let points = '';
    if (chartType === 'line' && n > 0) {
      points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    }

    const styles = {
      container: {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        padding: '20px',
        maxHeight: '500px',
        overflowY: 'auto',
        background: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
        borderRadius: '12px',
        color: '#fff'
      },
      header: {
        fontSize: '18px',
        fontWeight: 'bold',
        marginBottom: '10px'
      },
      subtitle: {
        fontSize: '12px',
        opacity: '0.9',
        marginBottom: '12px'
      },
      svgWrap: {
        background: 'rgba(255,255,255,0.12)',
        borderRadius: '10px',
        padding: '10px'
      },
      summary: {
        marginTop: '14px',
        fontSize: '13px',
        lineHeight: '1.5',
        opacity: '0.95'
      }
    };

    if (n === 0) {
      return React.createElement('div', { style: styles.container },
        React.createElement('div', { style: styles.header }, `📈 ${title}`),
        React.createElement('div', { style: styles.subtitle }, 'No chart data available')
      );
    }

    const tooltip = hoverIndex != null && hoverIndex >= 0 && hoverIndex < n
      ? `${labels[hoverIndex] ?? ''}: ${values[hoverIndex]}${seriesLabel ? ` (${seriesLabel})` : ''}`
      : null;

    return React.createElement('div', { style: styles.container },
      React.createElement('div', { style: styles.header }, `📈 ${title}`),
      (seriesLabel ? React.createElement('div', { style: styles.subtitle }, seriesLabel) : null),
      React.createElement('div', { style: styles.svgWrap },
        React.createElement('svg', {
          width,
          height,
          viewBox: `0 0 ${width} ${height}`,
          style: { width: '100%', height: 'auto', display: 'block' }
        }, [
          // axes
          React.createElement('line', { key: 'xaxis', x1: pad, y1: height - pad, x2: width - pad, y2: height - pad, stroke: 'rgba(255,255,255,0.55)', strokeWidth: 1 }),
          React.createElement('line', { key: 'yaxis', x1: pad, y1: pad, x2: pad, y2: height - pad, stroke: 'rgba(255,255,255,0.55)', strokeWidth: 1 }),
          (chartType === 'bar'
            ? values.map((v, i) => {
              const barW = (width - pad * 2) / n;
              const bx = pad + i * barW + barW * 0.15;
              const bw = barW * 0.7;
              const by = y(v);
              const bh = (height - pad) - by;
              return React.createElement('rect', {
                key: `bar-${i}`,
                x: bx,
                y: by,
                width: bw,
                height: bh,
                fill: 'rgba(255,255,255,0.85)',
                onMouseEnter: () => setHoverIndex(i),
                onMouseLeave: () => setHoverIndex(null)
              });
            })
            : React.createElement('polyline', {
              key: 'line',
              fill: 'none',
              stroke: 'rgba(255,255,255,0.9)',
              strokeWidth: 2,
              points
            })),
          // points for line
          (chartType === 'bar'
            ? null
            : values.map((v, i) =>
              React.createElement('circle', {
                key: `pt-${i}`,
                cx: x(i),
                cy: y(v),
                r: hoverIndex === i ? 5 : 3,
                fill: hoverIndex === i ? '#ffd700' : 'rgba(255,255,255,0.95)',
                onMouseEnter: () => setHoverIndex(i),
                onMouseLeave: () => setHoverIndex(null)
              })
            )),
          // tooltip
          (tooltip
            ? React.createElement('text', {
              key: 'tooltip',
              x: pad,
              y: pad - 8,
              fill: 'rgba(255,255,255,0.95)',
              fontSize: 12
            }, tooltip)
            : null)
        ])
      ),
      (description ? React.createElement('div', { style: styles.summary }, description) : null),
      (keyFacts.length > 0
        ? React.createElement('div', {
          style: {
            marginTop: '12px',
            paddingTop: '10px',
            borderTop: '1px solid rgba(255,255,255,0.35)'
          }
        }, [
          React.createElement('div', { key: 'kf-h', style: { fontWeight: 'bold', marginBottom: '6px' } }, 'Observations'),
          React.createElement('ul', { key: 'kf-l', style: { margin: '0', paddingLeft: '18px', lineHeight: '1.55', opacity: '0.95' } },
            keyFacts.map((fact, idx) => React.createElement('li', { key: idx }, formatKeyFact(fact)))
          )
        ])
        : null)
    );
  },

  /**
   * DataTable Widget Component
   */
  DataTable: ({ data }) => {
    if (typeof React === 'undefined' || !React) {
      console.error('[WidgetTemplates] React is not loaded yet');
      return null;
    }

    const title = data?.title || 'Table';
    const headers = Array.isArray(data?.headers) ? data.headers : [];
    const rows = Array.isArray(data?.rows) ? data.rows : [];
    const description = data?.description || data?.text || '';
    const keyFacts = Array.isArray(data?.keyFacts) ? data.keyFacts : [];

    function formatKeyFact(fact) {
      if (fact == null) return '';
      if (typeof fact === 'string' || typeof fact === 'number' || typeof fact === 'boolean') return String(fact);
      if (typeof fact === 'object') {
        const label = fact.label ?? fact.title ?? fact.name ?? fact.key;
        const value = fact.value ?? fact.text ?? fact.fact ?? fact.description;
        if (label != null && value != null) return `${String(label)}: ${String(value)}`;
        if (value != null) return String(value);
        if (label != null) return String(label);
      }
      return String(fact);
    }

    const styles = {
      container: {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        padding: '20px',
        maxHeight: '500px',
        overflowY: 'auto',
        background: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
        borderRadius: '12px',
        color: '#003'
      },
      header: {
        fontSize: '18px',
        fontWeight: 'bold',
        marginBottom: '10px',
        color: '#003'
      },
      text: {
        fontSize: '13px',
        lineHeight: '1.5',
        marginBottom: '12px',
        color: 'rgba(0,0,0,0.75)'
      },
      tableWrap: {
        overflowX: 'auto',
        background: 'rgba(255,255,255,0.7)',
        borderRadius: '10px',
        padding: '10px'
      },
      table: {
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: '12px'
      },
      th: {
        textAlign: 'left',
        padding: '8px',
        borderBottom: '1px solid rgba(0,0,0,0.15)',
        fontWeight: '600'
      },
      td: {
        padding: '8px',
        borderBottom: '1px solid rgba(0,0,0,0.10)',
        verticalAlign: 'top'
      }
    };

    return React.createElement('div', { style: styles.container },
      React.createElement('div', { style: styles.header }, `📋 ${title}`),
      (description ? React.createElement('div', { style: styles.text }, description) : null),
      React.createElement('div', { style: styles.tableWrap },
        React.createElement('table', { style: styles.table }, [
          (headers.length
            ? React.createElement('thead', { key: 'thead' },
              React.createElement('tr', null, headers.map((h, i) =>
                React.createElement('th', { key: i, style: styles.th }, String(h))
              ))
            )
            : null),
          React.createElement('tbody', { key: 'tbody' },
            rows.slice(0, 25).map((row, r) =>
              React.createElement('tr', { key: r },
                (Array.isArray(row) ? row : []).slice(0, headers.length || 20).map((cell, c) =>
                  React.createElement('td', { key: c, style: styles.td }, String(cell))
                )
              )
            )
          )
        ])
      ),
      (keyFacts.length > 0
        ? React.createElement('div', {
          style: {
            marginTop: '12px',
            paddingTop: '10px',
            borderTop: '1px solid rgba(0,0,0,0.15)'
          }
        }, [
          React.createElement('div', { key: 'kf-h', style: { fontWeight: 'bold', marginBottom: '6px' } }, 'Observations'),
          React.createElement('ul', { key: 'kf-l', style: { margin: '0', paddingLeft: '18px', lineHeight: '1.55', color: 'rgba(0,0,0,0.75)' } },
            keyFacts.map((fact, idx) => React.createElement('li', { key: idx }, formatKeyFact(fact)))
          )
        ])
        : null)
    );
  }
};

// Export for use in content script
window.WidgetTemplates = WidgetTemplates;

