/**
 * components/Navbar.jsx
 * ----------------------
 * Top navigation bar with glassmorphism styling.
 * Shows a pulsing status indicator for backend connectivity.
 */

import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { healthCheck } from '../services/api';
import './Navbar.css';

export default function Navbar() {
  const [backendStatus, setBackendStatus] = useState('checking');
  // 'checking' | 'online' | 'offline'

  useEffect(() => {
    healthCheck()
      .then(() => setBackendStatus('online'))
      .catch(() => setBackendStatus('offline'));
  }, []);

  return (
    <header className="navbar glass">
      <div className="container navbar__inner">
        {/* Brand */}
        <NavLink to="/" className="navbar__brand">
          <div className="navbar__logo">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="3" fill="var(--clr-primary)" />
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"
                stroke="var(--clr-primary)" strokeWidth="1.5" fill="none" />
              <path d="M12 6v2M12 16v2M6 12H4M20 12h-2"
                stroke="var(--clr-accent)" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
          <span className="navbar__title">
            <span className="navbar__title-ssc">SSC</span>
            <span className="navbar__title-sub">System Sentience Core</span>
          </span>
        </NavLink>

        {/* Nav links */}
        <nav className="navbar__links" aria-label="Main navigation">
          <NavLink to="/" end className="navbar__link">Analyze</NavLink>
          <NavLink to="/results" className="navbar__link">Results</NavLink>
        </nav>

        {/* Backend status pill */}
        <div className={`navbar__status navbar__status--${backendStatus}`} aria-label={`Backend ${backendStatus}`}>
          <span className="navbar__status-dot" />
          <span className="navbar__status-label">
            {backendStatus === 'checking' ? 'Connecting…' : backendStatus === 'online' ? 'Backend Online' : 'Backend Offline'}
          </span>
        </div>
      </div>
    </header>
  );
}
