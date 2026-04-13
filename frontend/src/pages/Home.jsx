/**
 * pages/Home.jsx
 * --------------
 * Landing page — hero branding + GitHub repo URL input form.
 * On submit, calls the Flask backend and navigates to /results.
 */

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyzeRepository } from '../services/api';
import './Home.css';

const EXAMPLE_REPOS = [
  'https://github.com/psf/requests',
  'https://github.com/pallets/flask',
  'https://github.com/numpy/numpy',
];

export default function Home() {
  const navigate  = useNavigate();
  const [repoUrl, setRepoUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!repoUrl.trim()) return;
    setError('');
    setLoading(true);
    try {
      const result = await analyzeRepository(repoUrl.trim());
      // Store result in sessionStorage so Results page can read it
      sessionStorage.setItem('ssc_analysis', JSON.stringify(result));
      navigate('/results');
    } catch (err) {
      const message =
        err.response?.data?.message ??
        err.message ??
        'Unexpected error. Is the Flask backend running?';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  function useExample(url) {
    setRepoUrl(url);
    setError('');
  }

  return (
    <div className="home">
      {/* Background grid */}
      <div className="home__grid-bg" aria-hidden="true" />

      {/* Hero */}
      <section className="home__hero container">
        <div className="home__badge-row">
          <span className="badge badge-primary">AI-Powered</span>
          <span className="badge badge-accent">Graph Analysis</span>
        </div>

        <h1 className="home__title">
          Predict System
          <br />
          <span className="home__title-gradient">Collapse Before It Happens</span>
        </h1>

        <p className="home__subtitle">
          SSC analyses your GitHub repository's dependency graph, detects architectural
          fragility, circular dependencies, and coupling risk — powering predictive
          insights before failures cascade.
        </p>

        {/* Analyzer form */}
        <form className="home__form glass" onSubmit={handleSubmit} noValidate>
          <label className="home__form-label" htmlFor="repo-url">
            GitHub Repository URL
          </label>
          <div className="home__input-row">
            <div className="home__input-wrap">
              <svg className="home__input-icon" width="18" height="18" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35
                  6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1
                  S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07
                  5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44
                  7A3.37 3.37 0 0 0 9 18.13V22" />
              </svg>
              <input
                id="repo-url"
                type="url"
                className="home__input"
                placeholder="https://github.com/owner/repository"
                value={repoUrl}
                onChange={e => setRepoUrl(e.target.value)}
                disabled={loading}
                autoComplete="off"
                spellCheck="false"
              />
            </div>
            <button
              type="submit"
              className="home__submit-btn"
              disabled={loading || !repoUrl.trim()}
            >
              {loading ? (
                <>
                  <span className="home__spinner" aria-hidden="true" />
                  Analysing…
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
                  </svg>
                  Analyse
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="home__error" role="alert">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              {error}
            </div>
          )}

          {/* Example repos */}
          <div className="home__examples">
            <span className="home__examples-label text-muted">Try an example:</span>
            {EXAMPLE_REPOS.map(url => (
              <button
                key={url}
                type="button"
                className="home__example-chip"
                onClick={() => useExample(url)}
                disabled={loading}
              >
                {url.replace('https://github.com/', '')}
              </button>
            ))}
          </div>
        </form>
      </section>

      {/* Feature cards */}
      <section className="home__features container" aria-label="Platform features">
        {FEATURES.map(f => (
          <div key={f.title} className="card home__feature-card">
            <div className="home__feature-icon" aria-hidden="true">{f.icon}</div>
            <h3 className="home__feature-title">{f.title}</h3>
            <p className="home__feature-desc text-dim">{f.desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

const FEATURES = [
  {
    icon: '🕸️',
    title: 'Dependency Graph',
    desc: 'Visualises module relationships as directed graphs — internal coupling, external dependencies, and unreachable modules.',
  },
  {
    icon: '🔄',
    title: 'Cycle Detection',
    desc: 'Automatically identifies circular import chains that create tight coupling and reduce system resilience.',
  },
  {
    icon: '📊',
    title: 'Coupling Metrics',
    desc: 'Computes fan-in, fan-out, PageRank centrality, and density to quantify structural risk.',
  },
  {
    icon: '🤖',
    title: 'ML-Ready Output',
    desc: 'Data structures designed for Random Forest training — predict which modules are most fragile before they break.',
  },
  {
    icon: '🗄️',
    title: 'DB Integration',
    desc: 'Analysis results serialise into PostgreSQL-ready records for historical tracking and trend analysis.',
  },
  {
    icon: '⚡',
    title: 'GitHub API Native',
    desc: 'One-shot tree-API fetch for entire repositories — no cloning required, respects rate limits.',
  },
];
