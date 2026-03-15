import React, { useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts'

const SCORE_COLORS = {
  faithfulness: '#6366f1',
  relevance: '#10b981',
  hallucination_rate: '#f59e0b',
}

const SCORE_LABELS = {
  faithfulness: 'Faithfulness',
  relevance: 'Relevance',
  hallucination_rate: 'Hallucination-Free',
}

const MODEL_DISPLAY = { claude: 'Claude', gpt4o: 'GPT-4o' }
const STRATEGY_DISPLAY = {
  vanilla: 'Vanilla', cot: 'CoT', few_shot: 'Few-Shot', structured: 'Structured',
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: '#1e293b', color: '#f8fafc',
      borderRadius: '10px', padding: '12px 16px',
      fontSize: '13px', boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
    }}>
      <div style={{ fontWeight: 600, marginBottom: '8px' }}>{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: p.fill, flexShrink: 0 }} />
          <span style={{ color: '#94a3b8' }}>{SCORE_LABELS[p.dataKey]}:</span>
          <strong>{Number(p.value).toFixed(2)}</strong>
        </div>
      ))}
    </div>
  )
}

export default function ScoreChart({ results }) {
  const [groupBy, setGroupBy] = useState('variant') // 'variant' | 'model' | 'strategy'

  if (!results || results.length === 0) return null

  // Build chart data: one bar group per unique label based on groupBy
  const getLabel = (r) => {
    if (groupBy === 'model') return `${r.variant_name} / ${MODEL_DISPLAY[r.model] || r.model}`
    if (groupBy === 'strategy') return `${r.variant_name} / ${STRATEGY_DISPLAY[r.strategy] || r.strategy}`
    return r.variant_name
  }

  // Aggregate: average scores for rows sharing the same label
  const aggMap = {}
  results.forEach((r) => {
    const lbl = getLabel(r)
    if (!aggMap[lbl]) aggMap[lbl] = { label: lbl, faithfulness: [], relevance: [], hallucination_rate: [] }
    aggMap[lbl].faithfulness.push(r.scores.faithfulness)
    aggMap[lbl].relevance.push(r.scores.relevance)
    aggMap[lbl].hallucination_rate.push(r.scores.hallucination_rate)
  })

  const avg = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length

  const chartData = Object.values(aggMap).map((g) => ({
    name: g.label,
    faithfulness: parseFloat(avg(g.faithfulness).toFixed(2)),
    relevance: parseFloat(avg(g.relevance).toFixed(2)),
    hallucination_rate: parseFloat(avg(g.hallucination_rate).toFixed(2)),
  }))

  const btnStyle = (active) => ({
    padding: '6px 14px',
    borderRadius: '6px',
    border: '1px solid',
    borderColor: active ? '#6366f1' : '#d1d5db',
    background: active ? '#eef2ff' : '#fff',
    color: active ? '#4f46e5' : '#374151',
    fontSize: '13px',
    fontWeight: active ? 600 : 400,
    cursor: 'pointer',
  })

  return (
    <div style={{
      background: '#fff',
      borderRadius: '12px',
      border: '1px solid #e2e8f0',
      padding: '24px',
      marginBottom: '20px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
        <div>
          <div style={{ fontSize: '15px', fontWeight: 600, color: '#1e293b' }}>Score Comparison</div>
          <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>All scores on 0–10 scale (higher = better)</div>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', color: '#64748b', marginRight: '4px' }}>Group by:</span>
          {[['variant', 'Variant'], ['model', 'Model'], ['strategy', 'Strategy']].map(([val, lbl]) => (
            <button key={val} style={btnStyle(groupBy === val)} onClick={() => setGroupBy(val)}>{lbl}</button>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={320}>
        <BarChart
          data={chartData}
          margin={{ top: 4, right: 16, left: 0, bottom: 60 }}
          barGap={4}
          barCategoryGap="25%"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 12, fill: '#64748b' }}
            angle={-30}
            textAnchor="end"
            interval={0}
          />
          <YAxis domain={[0, 10]} tick={{ fontSize: 12, fill: '#64748b' }} />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            wrapperStyle={{ paddingTop: '12px', fontSize: '13px' }}
            formatter={(value) => SCORE_LABELS[value] || value}
          />
          <ReferenceLine y={5} stroke="#cbd5e1" strokeDasharray="4 4" />
          {Object.entries(SCORE_COLORS).map(([key, color]) => (
            <Bar key={key} dataKey={key} fill={color} radius={[4, 4, 0, 0]} maxBarSize={40} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
