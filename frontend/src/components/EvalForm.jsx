import React, { useState } from 'react'
import axios from 'axios'

const API = 'http://localhost:8000'

const ALL_STRATEGIES = ['vanilla', 'cot', 'few_shot', 'structured']
const ALL_MODELS = ['claude', 'gemini']

const STRATEGY_LABELS = {
  vanilla: 'Vanilla',
  cot: 'Chain-of-Thought',
  few_shot: 'Few-Shot',
  structured: 'Structured (JSON)',
}

const MODEL_LABELS = {
  claude: 'Claude (Sonnet 4)',
  gemini: 'Gemini 1.5 Flash',
}

const s = {
  card: {
    background: '#fff',
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
    padding: '28px',
    marginBottom: '20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
  sectionTitle: {
    fontSize: '15px', fontWeight: 600, color: '#1e293b',
    marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px',
  },
  label: { fontSize: '13px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' },
  input: {
    width: '100%', padding: '10px 12px', border: '1px solid #d1d5db',
    borderRadius: '8px', fontSize: '14px', outline: 'none', transition: 'border-color 0.15s',
  },
  textarea: {
    width: '100%', padding: '10px 12px', border: '1px solid #d1d5db',
    borderRadius: '8px', fontSize: '14px', outline: 'none',
    resize: 'vertical', minHeight: '80px', fontFamily: 'inherit',
  },
  row: { display: 'flex', gap: '12px', alignItems: 'flex-start' },
  checkRow: { display: 'flex', flexWrap: 'wrap', gap: '12px' },
  checkLabel: {
    display: 'flex', alignItems: 'center', gap: '8px',
    padding: '8px 14px', border: '1px solid #d1d5db',
    borderRadius: '8px', cursor: 'pointer', fontSize: '14px',
    userSelect: 'none', transition: 'all 0.15s',
  },
  variantCard: {
    border: '1px solid #e2e8f0', borderRadius: '10px',
    padding: '16px', marginBottom: '12px', position: 'relative',
    background: '#fafafa',
  },
  btnPrimary: {
    background: '#6366f1', color: '#fff', border: 'none',
    padding: '12px 28px', borderRadius: '8px', fontSize: '15px',
    fontWeight: 600, cursor: 'pointer', width: '100%',
    transition: 'background 0.15s',
  },
  btnSecondary: {
    background: '#f1f5f9', color: '#374151', border: '1px solid #d1d5db',
    padding: '8px 14px', borderRadius: '8px', fontSize: '13px',
    cursor: 'pointer', fontWeight: 500,
  },
  btnDanger: {
    background: 'none', color: '#ef4444', border: 'none',
    position: 'absolute', top: '12px', right: '12px',
    cursor: 'pointer', fontSize: '18px', lineHeight: 1,
  },
  error: {
    background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca',
    borderRadius: '8px', padding: '12px 16px', marginBottom: '16px', fontSize: '14px',
  },
  loading: {
    background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe',
    borderRadius: '8px', padding: '12px 16px', marginBottom: '16px', fontSize: '14px',
    display: 'flex', alignItems: 'center', gap: '10px',
  },
  uploadBox: {
    border: '2px dashed #d1d5db', borderRadius: '8px',
    padding: '24px', textAlign: 'center', cursor: 'pointer',
    color: '#64748b', fontSize: '14px', transition: 'border-color 0.15s',
  },
  exampleRow: {
    display: 'grid', gridTemplateColumns: '1fr 1fr auto',
    gap: '8px', marginBottom: '8px', alignItems: 'start',
  },
  successBadge: {
    display: 'inline-flex', alignItems: 'center', gap: '6px',
    background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0',
    borderRadius: '6px', padding: '4px 10px', fontSize: '12px', fontWeight: 500,
  },
}

export default function EvalForm({ onComplete }) {
  const [basePrompt, setBasePrompt] = useState('')
  const [variants, setVariants] = useState([{ name: 'Variant A', prompt: '' }])
  const [strategies, setStrategies] = useState(['vanilla'])
  const [models, setModels] = useState(['claude', 'gemini'])
  const [docId, setDocId] = useState(null)
  const [docName, setDocName] = useState(null)
  const [examples, setExamples] = useState([{ input: '', output: '' }])
  const [structuredSchema, setStructuredSchema] = useState('')
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)

  // --- Variant management ---
  const addVariant = () =>
    setVariants((v) => [...v, { name: `Variant ${String.fromCharCode(65 + v.length)}`, prompt: '' }])

  const removeVariant = (i) =>
    setVariants((v) => v.filter((_, idx) => idx !== i))

  const updateVariant = (i, field, value) =>
    setVariants((v) => v.map((vr, idx) => (idx === i ? { ...vr, [field]: value } : vr)))

  // --- Strategy / model toggles ---
  const toggle = (arr, setArr, value) =>
    setArr((a) => a.includes(value) ? a.filter((x) => x !== value) : [...a, value])

  // --- Few-shot examples ---
  const addExample = () => setExamples((e) => [...e, { input: '', output: '' }])
  const removeExample = (i) => setExamples((e) => e.filter((_, idx) => idx !== i))
  const updateExample = (i, field, value) =>
    setExamples((e) => e.map((ex, idx) => (idx === i ? { ...ex, [field]: value } : ex)))

  // --- Document upload ---
  const handleFileUpload = async (file) => {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const form = new FormData()
      form.append('file', file)
      const { data } = await axios.post(`${API}/upload-doc`, form)
      setDocId(data.doc_id)
      setDocName(data.filename)
    } catch (e) {
      setError(e.response?.data?.detail || 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  // --- Submit ---
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)

    if (!basePrompt.trim()) return setError('Base prompt is required.')
    if (variants.some((v) => !v.prompt.trim())) return setError('All variant prompts must be filled in.')
    if (strategies.length === 0) return setError('Select at least one strategy.')
    if (models.length === 0) return setError('Select at least one model.')

    let parsedSchema = null
    if (strategies.includes('structured') && structuredSchema.trim()) {
      try {
        parsedSchema = JSON.parse(structuredSchema)
      } catch {
        return setError('Structured schema is not valid JSON.')
      }
    }

    const payload = {
      base_prompt: basePrompt,
      variants: variants.map((v) => ({ name: v.name, prompt: v.prompt })),
      strategies,
      models,
      doc_id: docId,
      few_shot_examples: strategies.includes('few_shot')
        ? examples.filter((ex) => ex.input.trim() && ex.output.trim())
        : null,
      structured_schema: parsedSchema,
    }

    setLoading(true)
    try {
      const { data } = await axios.post(`${API}/evaluate`, payload)
      onComplete(data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Evaluation failed. Check the backend logs.')
    } finally {
      setLoading(false)
    }
  }

  const isChecked = (arr, val) => arr.includes(val)

  return (
    <form onSubmit={handleSubmit}>
      {/* Base prompt */}
      <div style={s.card}>
        <div style={s.sectionTitle}>📝 Base Prompt (Question / Task)</div>
        <textarea
          style={s.textarea}
          placeholder="What is the capital of France?"
          value={basePrompt}
          onChange={(e) => setBasePrompt(e.target.value)}
          rows={3}
        />
      </div>

      {/* Prompt variants */}
      <div style={s.card}>
        <div style={s.sectionTitle}>🔀 Prompt Variants</div>
        {variants.map((v, i) => (
          <div key={i} style={s.variantCard}>
            {variants.length > 1 && (
              <button type="button" style={s.btnDanger} onClick={() => removeVariant(i)}>✕</button>
            )}
            <label style={s.label}>Name</label>
            <input
              style={{ ...s.input, marginBottom: '10px' }}
              value={v.name}
              onChange={(e) => updateVariant(i, 'name', e.target.value)}
              placeholder="e.g. Concise prompt"
            />
            <label style={s.label}>Prompt</label>
            <textarea
              style={s.textarea}
              value={v.prompt}
              onChange={(e) => updateVariant(i, 'prompt', e.target.value)}
              placeholder="Write a helpful, concise answer about {topic}."
            />
          </div>
        ))}
        <button type="button" style={s.btnSecondary} onClick={addVariant}>+ Add variant</button>
      </div>

      {/* Strategies */}
      <div style={s.card}>
        <div style={s.sectionTitle}>🧠 Prompt Strategies</div>
        <div style={s.checkRow}>
          {ALL_STRATEGIES.map((strat) => (
            <label
              key={strat}
              style={{
                ...s.checkLabel,
                borderColor: isChecked(strategies, strat) ? '#6366f1' : '#d1d5db',
                background: isChecked(strategies, strat) ? '#eef2ff' : '#fff',
                color: isChecked(strategies, strat) ? '#4f46e5' : '#374151',
              }}
            >
              <input
                type="checkbox"
                checked={isChecked(strategies, strat)}
                onChange={() => toggle(strategies, setStrategies, strat)}
                style={{ accentColor: '#6366f1' }}
              />
              {STRATEGY_LABELS[strat]}
            </label>
          ))}
        </div>

        {/* Few-shot examples */}
        {strategies.includes('few_shot') && (
          <div style={{ marginTop: '20px' }}>
            <label style={s.label}>Few-Shot Examples</label>
            {examples.map((ex, i) => (
              <div key={i} style={s.exampleRow}>
                <textarea
                  style={{ ...s.textarea, minHeight: '60px' }}
                  placeholder="Input / question"
                  value={ex.input}
                  onChange={(e) => updateExample(i, 'input', e.target.value)}
                />
                <textarea
                  style={{ ...s.textarea, minHeight: '60px' }}
                  placeholder="Expected output / answer"
                  value={ex.output}
                  onChange={(e) => updateExample(i, 'output', e.target.value)}
                />
                {examples.length > 1 && (
                  <button type="button" style={{ ...s.btnDanger, position: 'static', fontSize: '14px' }} onClick={() => removeExample(i)}>✕</button>
                )}
              </div>
            ))}
            <button type="button" style={s.btnSecondary} onClick={addExample}>+ Add example</button>
          </div>
        )}

        {/* Structured schema */}
        {strategies.includes('structured') && (
          <div style={{ marginTop: '20px' }}>
            <label style={s.label}>JSON Schema (optional — describes expected output shape)</label>
            <textarea
              style={s.textarea}
              placeholder={'{\n  "type": "object",\n  "properties": {\n    "answer": { "type": "string" }\n  }\n}'}
              value={structuredSchema}
              onChange={(e) => setStructuredSchema(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* Models */}
      <div style={s.card}>
        <div style={s.sectionTitle}>🤖 Models to Benchmark</div>
        <div style={s.checkRow}>
          {ALL_MODELS.map((m) => (
            <label
              key={m}
              style={{
                ...s.checkLabel,
                borderColor: isChecked(models, m) ? '#6366f1' : '#d1d5db',
                background: isChecked(models, m) ? '#eef2ff' : '#fff',
                color: isChecked(models, m) ? '#4f46e5' : '#374151',
              }}
            >
              <input
                type="checkbox"
                checked={isChecked(models, m)}
                onChange={() => toggle(models, setModels, m)}
                style={{ accentColor: '#6366f1' }}
              />
              {MODEL_LABELS[m]}
            </label>
          ))}
        </div>
      </div>

      {/* Document upload */}
      <div style={s.card}>
        <div style={s.sectionTitle}>📄 Source Document (optional — for RAG grounding)</div>
        {docId ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={s.successBadge}>✓ {docName}</span>
            <button
              type="button"
              style={{ ...s.btnSecondary, color: '#ef4444' }}
              onClick={() => { setDocId(null); setDocName(null) }}
            >
              Remove
            </button>
          </div>
        ) : (
          <label
            style={s.uploadBox}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); handleFileUpload(e.dataTransfer.files[0]) }}
          >
            {uploading ? '⏳ Uploading…' : '📎 Drop a PDF or .txt file here, or click to browse'}
            <input
              type="file"
              accept=".pdf,.txt"
              style={{ display: 'none' }}
              onChange={(e) => handleFileUpload(e.target.files[0])}
            />
          </label>
        )}
      </div>

      {error && <div style={s.error}>⚠ {error}</div>}
      {loading && (
        <div style={s.loading}>
          <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⏳</span>
          Running evaluation — this may take 30–60 seconds…
        </div>
      )}

      <button type="submit" style={s.btnPrimary} disabled={loading}>
        {loading ? 'Evaluating…' : '⚡ Run Evaluation'}
      </button>
    </form>
  )
}
