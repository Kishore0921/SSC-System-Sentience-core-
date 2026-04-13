/**
 * pages/Results.jsx
 * -----------------
 * Displays the full analysis result for a repository.
 * Reads serialised result from sessionStorage (set by Home.jsx after API call).
 * If no data is present, prompts the user to go back and run an analysis first.
 */

import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import GraphStats from '../components/GraphStats';
import FileList   from '../components/FileList';
import { remediateAnalysis } from '../services/api';
import './Results.css';

export default function Results() {
  const navigate = useNavigate();

  // Deserialise from sessionStorage
  const data = useMemo(() => {
    try {
      const raw = sessionStorage.getItem('ssc_analysis');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  // Remediation playbook state
  const [playbook, setPlaybook]       = useState(null);
  const [pbLoading, setPbLoading]     = useState(false);
  const [pbError, setPbError]         = useState(null);

  // No data: user landed here directly
  if (!data) {
    return (
      <div className="results-empty container">
        <div className="results-empty__icon" aria-hidden="true">🕸️</div>
        <h2 className="results-empty__title">No Analysis Data</h2>
        <p className="results-empty__sub text-muted">
          Submit a GitHub repository on the Analyse page to see results here.
        </p>
        <Link to="/" className="results-back-btn">← Go to Analyse</Link>
      </div>
    );
  }

  const { repository: repo, files, graph_statistics: stats } = data;
  const analyzedCount = files.filter(f => !f.skipped).length;
  const skippedCount  = files.filter(f =>  f.skipped).length;

  async function handleRemediate() {
    setPbLoading(true);
    setPbError(null);
    setPlaybook(null);
    try {
      const result = await remediateAnalysis(data);
      if (result.status === 'success') {
        setPlaybook(result.playbook);
      } else {
        const detail = result.details ? ` — ${result.details}` : '';
        setPbError((result.message || 'Remediation failed.') + detail);
      }
    } catch (err) {
      const serverDetail = err?.response?.data?.details
        ? ` — ${err.response.data.details}` : '';
      const serverMsg = err?.response?.data?.message || '';
      setPbError((serverMsg || err.message || 'Network error.') + serverDetail);
    } finally {
      setPbLoading(false);
    }
  }

  return (
    <div className="results">
      <div className="container results__inner">

        {/* Page header */}
        <div className="results__page-header">
          <button className="results-back-btn" onClick={() => navigate('/')}>
            ← New Analysis
          </button>
          <div className="results__repo-meta card">
            <div className="results__repo-left">
              <a
                href={repo.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="results__repo-name"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35
                    6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1
                    S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07
                    5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44
                    7A3.37 3.37 0 0 0 9 18.13V22" />
                </svg>
                {repo.full_name}
              </a>
              {repo.description && (
                <p className="results__repo-desc text-muted">{repo.description}</p>
              )}
            </div>
            <div className="results__repo-right">
              {repo.language && <span className="badge badge-accent">{repo.language}</span>}
              <div className="results__repo-stat">
                <span className="results__repo-stat-icon" aria-hidden="true">⭐</span>
                <span>{repo.stars.toLocaleString()}</span>
              </div>
              <div className="results__repo-stat">
                <span className="results__repo-stat-icon" aria-hidden="true">🌿</span>
                <span>{repo.default_branch}</span>
              </div>
            </div>
          </div>

          {/* Quick summary pills */}
          <div className="results__pills">
            <SummaryPill label="Files Parsed" value={analyzedCount} color="success" />
            <SummaryPill label="Files Skipped" value={skippedCount} color="warning" />
            <SummaryPill label="Total Modules" value={stats.node_count} color="primary" />
            <SummaryPill label="Dependency Edges" value={stats.edge_count} color="accent" />
            <SummaryPill label="Cycles" value={stats.cycle_count}
              color={stats.has_cycles ? 'danger' : 'success'} />
          </div>
        </div>

        {/* Graph statistics */}
        <GraphStats stats={stats} />

        {/* ── AI Remediation Playbook ─────────────────────────────── */}
        <div className="playbook-section">
          <div className="playbook-section__header">
            <div>
              <h2 className="playbook-section__title">
                <span className="playbook-section__icon" aria-hidden="true">🛠️</span>
                AI Remediation Playbook
              </h2>
              <p className="playbook-section__subtitle text-muted">
                Generate an actionable refactoring plan powered by GPT-4o-mini
              </p>
            </div>
            <button
              id="remediate-btn"
              className={`remediate-btn${pbLoading ? ' remediate-btn--loading' : ''}`}
              onClick={handleRemediate}
              disabled={pbLoading}
            >
              {pbLoading ? (
                <>
                  <span className="remediate-btn__spinner" aria-hidden="true" />
                  Generating…
                </>
              ) : (
                <>✨ Generate Playbook</>
              )}
            </button>
          </div>

          {pbError && (
            <div className="playbook-error" role="alert">
              <span aria-hidden="true">⚠️</span> {pbError}
            </div>
          )}

          {playbook && (
            <div className="playbook-card card">
              <PlaybookSection
                icon="🔍"
                title="Issue Description"
                content={playbook.issue_description}
              />
              <PlaybookSection
                icon="📋"
                title="Refactoring Steps"
                content={
                  Array.isArray(playbook.refactoring_steps)
                    ? playbook.refactoring_steps
                    : [playbook.refactoring_steps]
                }
                isList
              />
              {playbook.refactored_code && (
                <div className="playbook-section-block">
                  <h3 className="playbook-section-block__title">
                    <span aria-hidden="true">💻</span> Refactored Code
                  </h3>
                  <pre className="playbook-code"><code>{playbook.refactored_code}</code></pre>
                </div>
              )}
              <PlaybookSection
                icon="📈"
                title="Projected SSI Impact"
                content={playbook.projected_ssi_impact}
              />
            </div>
          )}
        </div>
        {/* ────────────────────────────────────────────────────────── */}

        {/* File list */}
        <FileList files={files} />

      </div>
    </div>
  );
}

function SummaryPill({ label, value, color }) {
  return (
    <div className={`summary-pill summary-pill--${color}`}>
      <span className="summary-pill__value">{value}</span>
      <span className="summary-pill__label">{label}</span>
    </div>
  );
}

function PlaybookSection({ icon, title, content, isList = false }) {
  if (!content || (Array.isArray(content) && content.length === 0)) return null;
  return (
    <div className="playbook-section-block">
      <h3 className="playbook-section-block__title">
        <span aria-hidden="true">{icon}</span> {title}
      </h3>
      {isList ? (
        <ol className="playbook-steps">
          {content.map((step, i) => (
            <li key={i} className="playbook-steps__item">{step}</li>
          ))}
        </ol>
      ) : (
        <p className="playbook-text">{content}</p>
      )}
    </div>
  );
}
