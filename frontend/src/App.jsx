import React, { useState } from 'react'
import EvalForm from './components/EvalForm.jsx'
import ResultsTable from './components/ResultsTable.jsx'
import ScoreChart from './components/ScoreChart.jsx'

const styles = {
  header: {
    background: '#1e293b',
    color: '#f8fafc',
    padding: '16px 32px',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
  },
  logo: { fontSize: '24px', fontWeight: 700, letterSpacing: '-0.5px' },
  subtitle: { fontSize: '13px', color: '#94a3b8', marginTop: '2px' },
  tabs: {
    display: 'flex',
    gap: '4px',
    padding: '16px 32px 0',
    borderBottom: '1px solid #e2e8f0',
    background: '#fff',
  },
  tab: (active) => ({
    padding: '10px 20px',
    border: 'none',
    background: 'none',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: active ? 600 : 400,
    color: active ? '#6366f1' : '#64748b',
    borderBottom: active ? '2px solid #6366f1' : '2px solid transparent',
    marginBottom: '-1px',
    transition: 'all 0.15s',
  }),
  main: { maxWidth: '1200px', margin: '0 auto', padding: '32px' },
  resultsHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '24px',
  },
  h2: { fontSize: '20px', fontWeight: 600, color: '#1e293b' },
  empty: {
    textAlign: 'center',
    color: '#94a3b8',
    padding: '64px 0',
    fontSize: '15px',
  },
}

export default function App() {
  const [activeTab, setActiveTab] = useState('evaluate')
  const [latestResults, setLatestResults] = useState(null) // from last eval run

  const handleEvalComplete = (data) => {
    setLatestResults(data)
    setActiveTab('results')
  }

  return (
    <div>
      <header style={styles.header}>
        <div>
          <div style={styles.logo}>🔍 PromptLens</div>
          <div style={styles.subtitle}>Benchmark prompt variants across Claude &amp; GPT-4o</div>
        </div>
      </header>

      <nav style={styles.tabs}>
        {['evaluate', 'results'].map((tab) => (
          <button
            key={tab}
            style={styles.tab(activeTab === tab)}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'evaluate' ? '⚡ Evaluate' : '📊 Results'}
          </button>
        ))}
      </nav>

      <main style={styles.main}>
        {activeTab === 'evaluate' && (
          <EvalForm onComplete={handleEvalComplete} />
        )}

        {activeTab === 'results' && (
          <div>
            {latestResults ? (
              <>
                <div style={styles.resultsHeader}>
                  <h2 style={styles.h2}>Evaluation Results</h2>
                  <span style={{ fontSize: '13px', color: '#64748b' }}>
                    ID: {latestResults.evaluation_id}
                  </span>
                </div>
                <ScoreChart results={latestResults.results} />
                <ResultsTable results={latestResults.results} />
              </>
            ) : (
              <div style={styles.empty}>
                No results yet — run an evaluation on the Evaluate tab.
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
