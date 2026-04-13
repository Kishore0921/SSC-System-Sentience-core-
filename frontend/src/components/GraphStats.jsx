/**
 * components/GraphStats.jsx
 * -------------------------
 * Displays graph analysis statistics in a responsive grid of metric cards.
 * Each metric maps to a column in the future PostgreSQL analysis_runs table.
 */

import React from 'react';
import './GraphStats.css';

/**
 * @param {{ stats: import('../services/api').GraphStatistics }} props
 */
export default function GraphStats({ stats }) {
  if (!stats) return null;

  const riskLevel = deriveRiskLevel(stats);
  const riskBadge = {
    low:      { cls: 'badge-success',  label: 'Low Risk' },
    moderate: { cls: 'badge-warning',  label: 'Moderate Risk' },
    high:     { cls: 'badge-danger',   label: 'High Risk' },
  }[riskLevel];

  return (
    <section className="graph-stats">
      <div className="graph-stats__header">
        <h2 className="graph-stats__title">Graph Analysis</h2>
        <span className={`badge ${riskBadge.cls}`}>{riskBadge.label}</span>
      </div>

      {/* Primary metric grid */}
      <div className="graph-stats__grid">
        <MetricCard label="Modules" value={stats.node_count} icon="⬡"
          sub="Total nodes in graph" accent="primary" />
        <MetricCard label="Dependencies" value={stats.edge_count} icon="→"
          sub={`${stats.internal_edge_count} internal · ${stats.external_edge_count} external`} accent="accent" />
        <MetricCard label="Cycles Detected" value={stats.cycle_count} icon="🔄"
          sub={stats.has_cycles ? 'Circular imports exist' : 'No cycles — clean'} accent={stats.has_cycles ? 'danger' : 'success'} />
        <MetricCard label="Components" value={stats.weakly_connected_components} icon="◈"
          sub="Weakly connected groups" accent="accent" />
        <MetricCard label="Graph Density" value={stats.density.toFixed(4)} icon="≡"
          sub="0 = sparse · 1 = fully coupled" accent="primary" />
        <MetricCard label="Max Fan-In" value={stats.max_fan_in} icon="↘"
          sub="Most depended-upon module" accent={stats.max_fan_in > 10 ? 'danger' : 'primary'} />
        <MetricCard label="Avg Fan-Out" value={stats.avg_fan_out.toFixed(2)} icon="↗"
          sub="Average outgoing dependencies" accent="primary" />
        <MetricCard label="Max Fan-Out" value={stats.max_fan_out} icon="⇉"
          sub="Most import-heavy module" accent={stats.max_fan_out > 15 ? 'danger' : 'primary'} />
      </div>

      {/* Top nodes tables */}
      <div className="graph-stats__rankings">
        <TopNodeTable title="Most Depended-Upon" subtitle="by in-degree" nodes={stats.top_nodes_by_in_degree} />
        <TopNodeTable title="Structurally Critical" subtitle="by PageRank" nodes={stats.top_nodes_by_pagerank} />
      </div>

      {/* Cycles list */}
      {stats.has_cycles && stats.cycles_sample.length > 0 && (
        <div className="graph-stats__cycles card">
          <h3 className="graph-stats__cycles-title">
            <span>🔄</span> Circular Dependency Chains
            <span className="badge badge-danger">{stats.cycle_count}</span>
          </h3>
          <ul className="graph-stats__cycle-list">
            {stats.cycles_sample.map((cycle, i) => (
              <li key={i} className="graph-stats__cycle-item">
                <span className="graph-stats__cycle-num">{i + 1}</span>
                <code className="graph-stats__cycle-path">
                  {cycle.join(' → ')} → {cycle[0]}
                </code>
              </li>
            ))}
          </ul>
          {stats.cycle_count > stats.cycles_sample.length && (
            <p className="graph-stats__cycles-more text-muted">
              + {stats.cycle_count - stats.cycles_sample.length} more cycles not shown
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/* ---- Sub-components ---- */

function MetricCard({ label, value, icon, sub, accent = 'primary' }) {
  return (
    <div className={`metric-card card metric-card--${accent}`}>
      <div className="metric-card__icon" aria-hidden="true">{icon}</div>
      <div className="metric-card__value">{value}</div>
      <div className="metric-card__label">{label}</div>
      <div className="metric-card__sub text-muted">{sub}</div>
    </div>
  );
}

function TopNodeTable({ title, subtitle, nodes }) {
  if (!nodes || nodes.length === 0) return null;
  return (
    <div className="top-node-table card">
      <div className="top-node-table__header">
        <span className="top-node-table__title">{title}</span>
        <span className="top-node-table__sub text-muted">{subtitle}</span>
      </div>
      <ol className="top-node-table__list">
        {nodes.map((node, i) => (
          <li key={node} className="top-node-table__item">
            <span className="top-node-table__rank">{i + 1}</span>
            <code className="top-node-table__module">{node}</code>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---- Risk derivation ---- */
function deriveRiskLevel(stats) {
  let score = 0;
  if (stats.has_cycles) score += 3;
  if (stats.density > 0.3) score += 2;
  if (stats.max_fan_in > 10) score += 1;
  if (stats.max_fan_out > 15) score += 1;
  if (score >= 4) return 'high';
  if (score >= 2) return 'moderate';
  return 'low';
}
