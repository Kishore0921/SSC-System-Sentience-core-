/**
 * components/FileList.jsx
 * -----------------------
 * Searchable, sortable table of all Python files found in the repository.
 * Shows path, size, dependencies count, and skipped status.
 */

import React, { useState, useMemo } from 'react';
import './FileList.css';

/**
 * @param {{ files: import('../services/api').FileRecord[] }} props
 */
export default function FileList({ files }) {
  const [query,   setQuery]   = useState('');
  const [sortKey, setSortKey] = useState('deps');  // 'path' | 'size' | 'deps'
  const [sortDir, setSortDir] = useState('desc');
  const [expanded, setExpanded] = useState(null);  // expanded row index

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return files
      .filter(f => f.path.toLowerCase().includes(q))
      .sort((a, b) => {
        let av, bv;
        if (sortKey === 'path')  { av = a.path; bv = b.path; }
        if (sortKey === 'size')  { av = a.size_bytes; bv = b.size_bytes; }
        if (sortKey === 'deps')  { av = a.dependencies.length; bv = b.dependencies.length; }
        if (sortDir === 'asc')   return av > bv ? 1 : -1;
        return av < bv ? 1 : -1;
      });
  }, [files, query, sortKey, sortDir]);

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const SortIcon = ({ k }) => {
    if (sortKey !== k) return <span className="file-list__sort-icon text-muted">↕</span>;
    return <span className="file-list__sort-icon text-primary">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  return (
    <section className="file-list">
      <div className="file-list__header">
        <div>
          <h2 className="file-list__title">Analysed Files</h2>
          <p className="file-list__count text-muted">
            {filtered.length} of {files.length} Python modules
          </p>
        </div>
        <div className="file-list__search-wrap">
          <svg className="file-list__search-icon" width="15" height="15" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="search"
            className="file-list__search"
            placeholder="Filter by path…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Filter files"
          />
        </div>
      </div>

      <div className="file-list__table-wrap">
        <table className="file-list__table">
          <thead>
            <tr>
              <th>
                <button className="file-list__th-btn" onClick={() => toggleSort('path')}>
                  File Path <SortIcon k="path" />
                </button>
              </th>
              <th>
                <button className="file-list__th-btn" onClick={() => toggleSort('deps')}>
                  Dependencies <SortIcon k="deps" />
                </button>
              </th>
              <th>
                <button className="file-list__th-btn" onClick={() => toggleSort('size')}>
                  Size <SortIcon k="size" />
                </button>
              </th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((file, i) => (
              <React.Fragment key={file.path}>
                <tr
                  className={`file-list__row ${expanded === i ? 'file-list__row--expanded' : ''}`}
                  onClick={() => setExpanded(expanded === i ? null : i)}
                  title="Click to expand imports"
                  tabIndex={0}
                  onKeyDown={e => e.key === 'Enter' && setExpanded(expanded === i ? null : i)}
                  role="button"
                  aria-expanded={expanded === i}
                >
                  <td>
                    <code className="file-list__path">{file.path}</code>
                  </td>
                  <td>
                    <span className={`badge ${file.dependencies.length > 10 ? 'badge-warning' : 'badge-primary'}`}>
                      {file.dependencies.length}
                    </span>
                  </td>
                  <td className="text-muted" style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                    {formatBytes(file.size_bytes)}
                  </td>
                  <td>
                    {file.skipped
                      ? <span className="badge badge-warning">Skipped</span>
                      : <span className="badge badge-success">Parsed</span>}
                  </td>
                </tr>

                {/* Expanded detail row */}
                {expanded === i && (
                  <tr className="file-list__detail-row">
                    <td colSpan={4}>
                      <div className="file-list__detail">
                        {file.skipped ? (
                          <p className="text-muted" style={{ fontSize: '13px' }}>
                            ⚠ Skipped: {file.skip_reason}
                          </p>
                        ) : (
                          <>
                            <div className="file-list__detail-section">
                              <span className="file-list__detail-label">Dependencies ({file.dependencies.length})</span>
                              <div className="file-list__dep-chips">
                                {file.dependencies.length > 0
                                  ? file.dependencies.map(dep => (
                                      <code key={dep} className="file-list__dep-chip">{dep}</code>
                                    ))
                                  : <span className="text-muted" style={{ fontSize: '12px' }}>No dependencies</span>}
                              </div>
                            </div>
                            <div className="file-list__detail-section">
                              <span className="file-list__detail-label">Raw Imports ({file.raw_imports.length})</span>
                              <pre className="file-list__raw-imports">
                                {file.raw_imports.join('\n') || '# No imports found'}
                              </pre>
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>

        {filtered.length === 0 && (
          <div className="file-list__empty">
            <p className="text-muted">No files match your filter.</p>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---- Helpers ---- */
function formatBytes(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
