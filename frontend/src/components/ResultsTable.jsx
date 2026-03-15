import React, { useState } from 'react'

const MODEL_DISPLAY = { claude: 'Claude Sonnet 4', gpt4o: 'GPT-4o' }
const STRATEGY_DISPLAY = {
  vanilla: 'Vanilla', cot: 'Chain-of-Thought',
  few_shot: 'Few-Shot', structured: 'Structured',
}

const score10Color = (score) => {
  // 0-10 scale; green = high, red = low
  const pct = score / 10
  if (pct >= 0.75) return '#16a34a'
  if (pct >= 0.5) return '#ca8a04'
  return '#dc2626'
}

const ScoreBadge = ({ value }) => (
  <span style={{
    display: 'inline-block',
    minWidth: '40px',
    textAlign: 'center',
    padding: '3px 8px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: 600,
    background: `${score10Color(value)}20`,
    color: score10Color(value),
  }}>
    {value.toFixed(1)}
  </span>
)

const s = {
  container: {
    background: '#fff',
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
    overflow: 'hidden',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
  tableHead: {
    background: '#f8fafc',
    borderBottom: '2px solid #e2e8f0',
  },
  th: {
    padding: '12px 16px',
    fontSize: '12px',
    fontWeight: 600,
    color: '#64748b',
    textAlign: 'left',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    cursor: 'pointer',
    userSelect: 'none',
    whiteSpace: 'nowrap',
  },
  td: {
    padding: '12px 16px',
    fontSize: '14px',
    color: '#374151',
    borderBottom: '1px solid #f1f5f9',
    verticalAlign: 'middle',
  },
  expandBtn: {
    background: 'none', border: '1px solid #d1d5db',
    borderRadius: '6px', padding: '4px 10px',
    fontSize: '12px', cursor: 'pointer', color: '#6366f1', fontWeight: 500,
  },
  expandedRow: {
    background: '#fafafa',
    borderBottom: '1px solid #e2e8f0',
  },
  expandedContent: {
    padding: '16px',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '20px',
  },
  codeBlock: {
    background: '#1e293b',
    color: '#e2e8f0',
    borderRadius: '8px',
    padding: '14px',
    fontSize: '12px',
    fontFamily: 'monospace',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxHeight: '200px',
    overflowY: 'auto',
  },
  blockLabel: { fontSize: '12px', fontWeight: 600, color: '#64748b', marginBottom: '6px' },
}

const SORT_KEYS = {
  'Variant': (r) => r.variant_name,
  'Strategy': (r) => r.strategy,
  'Model': (r) => r.model,
  'Faithfulness': (r) => r.scores.faithfulness,
  'Relevance': (r) => r.scores.relevance,
  'Hallucination': (r) => r.scores.hallucination_rate,
  'Latency (ms)': (r) => r.latency_ms,
  'Cost ($)': (r) => r.token_cost,
}

export default function ResultsTable({ results }) {
  const [expandedId, setExpandedId] = useState(null)
  const [sortKey, setSortKey] = useState('Faithfulness')
  const [sortAsc, setSortAsc] = useState(false)

  const handleSort = (key) => {
    if (sortKey === key) setSortAsc((a) => !a)
    else { setSortKey(key); setSortAsc(false) }
  }

  const sorted = [...results].sort((a, b) => {
    const fn = SORT_KEYS[sortKey]
    const va = fn(a); const vb = fn(b)
    return (sortAsc ? 1 : -1) * (typeof va === 'string' ? va.localeCompare(vb) : va - vb)
  })

  return (
    <div style={s.container}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead style={s.tableHead}>
          <tr>
            {Object.keys(SORT_KEYS).map((col) => (
              <th key={col} style={s.th} onClick={() => handleSort(col)}>
                {col} {sortKey === col ? (sortAsc ? '↑' : '↓') : ''}
              </th>
            ))}
            <th style={s.th}>Tokens</th>
            <th style={s.th}>Detail</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <React.Fragment key={r.id}>
              <tr style={{ background: expandedId === r.id ? '#f8fafc' : 'transparent' }}>
                <td style={s.td}><strong>{r.variant_name}</strong></td>
                <td style={s.td}>
                  <span style={{
                    background: '#eff6ff', color: '#2563eb',
                    borderRadius: '5px', padding: '2px 8px', fontSize: '12px', fontWeight: 500,
                  }}>
                    {STRATEGY_DISPLAY[r.strategy] || r.strategy}
                  </span>
                </td>
                <td style={s.td}>
                  <span style={{
                    background: r.model === 'claude' ? '#faf5ff' : '#f0fdf4',
                    color: r.model === 'claude' ? '#7c3aed' : '#16a34a',
                    borderRadius: '5px', padding: '2px 8px', fontSize: '12px', fontWeight: 500,
                  }}>
                    {MODEL_DISPLAY[r.model] || r.model}
                  </span>
                </td>
                <td style={s.td}><ScoreBadge value={r.scores.faithfulness} /></td>
                <td style={s.td}><ScoreBadge value={r.scores.relevance} /></td>
                <td style={s.td}><ScoreBadge value={r.scores.hallucination_rate} /></td>
                <td style={s.td}>{r.latency_ms.toFixed(0)}</td>
                <td style={s.td}>${r.token_cost.toFixed(5)}</td>
                <td style={s.td}>
                  {r.input_tokens + r.output_tokens}
                  <span style={{ color: '#94a3b8', fontSize: '11px' }}>
                    {' '}({r.input_tokens}↑ {r.output_tokens}↓)
                  </span>
                </td>
                <td style={s.td}>
                  <button
                    style={s.expandBtn}
                    onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                  >
                    {expandedId === r.id ? 'Hide' : 'View'}
                  </button>
                </td>
              </tr>

              {expandedId === r.id && (
                <tr style={s.expandedRow}>
                  <td colSpan={10} style={{ padding: 0 }}>
                    <div style={s.expandedContent}>
                      <div>
                        <div style={s.blockLabel}>PROMPT SENT</div>
                        <div style={s.codeBlock}>{r.prompt_used}</div>
                      </div>
                      <div>
                        <div style={s.blockLabel}>MODEL RESPONSE</div>
                        <div style={s.codeBlock}>{r.response}</div>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>

      {results.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px', color: '#94a3b8' }}>
          No results to display.
        </div>
      )}
    </div>
  )
}
