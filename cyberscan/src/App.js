import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import * as d3 from 'd3';
import { Shield, AlertTriangle, Scan, Search, Terminal } from 'lucide-react';

const API_URL = 'http://localhost:5001/api';

function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!url) return;
    
    setLoading(true);
    setError('');
    setData(null);

    try {
      const response = await axios.post(`${API_URL}/analyze`, { repo_url: url });
      setData(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to analyze repository. Ensure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container" style={{ padding: '2rem', maxWidth: '1400px', margin: '0 auto', position: 'relative', zIndex: 3 }}>
      <header style={{ marginBottom: '2rem', borderBottom: '1px solid var(--cy-primary)', paddingBottom: '1rem' }}>
        <h1 className="glitch-text" style={{ fontSize: '3rem', margin: 0, display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <Scan size={40} className="text-primary" />
          ARCHMIND System
        </h1>
        <p style={{ color: 'var(--cy-primary)', letterSpacing: '1px' }}>GLOBAL SECURITY & ENTROPY SCANNER_</p>
      </header>

      <form onSubmit={handleAnalyze} style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
        <input 
          type="text" 
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="ENTER TARGET GITHUB REPOSITORY URL..." 
          className="input-cyber"
        />
        <button type="submit" className="btn-cyber" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Search size={20} />
          INITIATE SCAN
        </button>
      </form>

      {error && (
        <div style={{ color: 'var(--cy-accent)', border: '1px solid var(--cy-accent)', padding: '1rem', marginBottom: '2rem', background: 'rgba(255,0,60,0.1)' }}>
          <AlertTriangle style={{ verticalAlign: 'middle', marginRight: '0.5rem' }}/>
          ERROR: {error}
        </div>
      )}

      {loading && (
        <div className="panel" style={{ textAlign: 'center', padding: '3rem' }}>
          <Terminal size={40} style={{ animation: 'blink 1s infinite alternate', color: 'var(--cy-primary)' }} />
          <h2 className="orbitron" style={{ marginTop: '1rem' }}>UPLOADING PAYLOAD... SCANNING REPO...</h2>
          <div className="loading-bar-container">
            <div className="loading-bar"></div>
          </div>
        </div>
      )}

      {data && (
        <div className="dashboard-grid">
          {/* SSI Gauge */}
          <div className="panel" style={{ gridColumn: 'span 1' }}>
            <h3 style={{ borderBottom: '1px solid #333', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
              <Shield size={18} style={{ marginRight: '0.5rem', verticalAlign: 'text-bottom' }}/> 
              SYSTEM SECURITY INDICATOR (SSI)
            </h3>
            <div className="gauge-container">
              <div className="gauge-circle" style={{ borderColor: data.risk.ssi_score < 40 ? 'var(--cy-accent)' : data.risk.ssi_score < 70 ? '#ffb700' : 'var(--cy-primary)' }}>
                <span className="gauge-value" style={{ color: data.risk.ssi_score < 40 ? 'var(--cy-accent)' : data.risk.ssi_score < 70 ? '#ffb700' : 'var(--cy-primary)' }}>
                  {data.risk.ssi_score}
                </span>
              </div>
              <h2 style={{ marginTop: '1.5rem', color: data.risk.ssi_score < 40 ? 'var(--cy-accent)' : 'inherit' }}>
                RISK: {data.risk.risk_level.toUpperCase()}
              </h2>
            </div>
          </div>

          {/* Entropy Heatmap */}
          <div className="panel" style={{ gridColumn: 'span 2' }}>
            <h3 style={{ borderBottom: '1px solid #333', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
              SHANNON ENTROPY HEATMAP
            </h3>
            <div style={{ marginBottom: '1rem' }}>
              AVG ENTROPY: <strong>{data.entropy.average_entropy.toFixed(3)}</strong>
            </div>
            <div className="heatmap-grid">
              {data.entropy.heatmap_data.map((item, idx) => {
                // Color mapping: 0-4 green, 4-6 yellow, >6 red
                let color = `rgb(0, ${Math.min(255, item.value * 30)}, 0)`;
                if (item.value > 5) color = `rgb(${Math.min(255, item.value * 40)}, ${Math.max(0, 200 - item.value * 20)}, 0)`;
                
                return (
                  <div 
                    key={idx} 
                    className="heatmap-cell" 
                    style={{ backgroundColor: color }}
                    title={`${item.name}\nEntropy: ${item.value.toFixed(2)}`}
                  ></div>
                )
              })}
            </div>
          </div>

          {/* Attack Simulation Graph */}
          <div className="panel" style={{ gridColumn: 'span 2' }}>
            <h3 style={{ borderBottom: '1px solid #333', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
              ATTACK PATH SIMULATION (D3 GRAPH)
            </h3>
            <D3Graph data={data.attack_simulation.graph} />
          </div>

          {/* Architecture Violations */}
          <div className="panel" style={{ gridColumn: 'span 1' }}>
            <h3 style={{ borderBottom: '1px solid #333', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
              ARCHITECTURAL VULNERABILITIES
            </h3>
            <div>
              <h4 style={{ marginBottom: '0.5rem', color: '#888' }}>DETECTED PATTERNS:</h4>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                {data.architecture.detected_patterns.map((p, i) => (
                  <span key={i} style={{ border: '1px solid var(--cy-primary)', padding: '0.25rem 0.5rem', fontSize: '0.85rem' }}>{p}</span>
                ))}
              </div>

              <h4 style={{ marginBottom: '0.5rem', color: '#888' }}>VIOLATIONS:</h4>
              {data.architecture.violations.length === 0 ? (
                <div style={{ color: 'var(--cy-primary)' }}>NO CRITICAL VIOLATIONS DETECTED</div>
              ) : (
                data.architecture.violations.map((v, i) => (
                  <div key={i} className="vulnerability-item vuln-high" style={{ fontSize: '0.9rem' }}>
                    [!] {v}
                  </div>
                ))
              )}

              <h4 style={{ marginBottom: '0.5rem', marginTop: '1.5rem', color: '#888' }}>SHADOW TWIN SIMULATION:</h4>
              {data.attack_simulation.vulnerabilities.map((v, i) => {
                const severeClass = v.severity === 'High' ? 'vuln-high' : v.severity === 'Medium' ? 'vuln-medium' : 'vuln-low';
                return (
                  <div key={i} className={`vulnerability-item ${severeClass}`} style={{ fontSize: '0.9rem' }}>
                    [{v.severity.toUpperCase()}] {v.vulnerability}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Simple React wrapper for D3 force-directed graph
function D3Graph({ data }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!data || !data.nodes || !svgRef.current) return;
    
    // Clear previous
    d3.select(svgRef.current).selectAll("*").remove();

    const width = svgRef.current.clientWidth || 600;
    const height = 300;

    const svg = d3.select(svgRef.current)
      .attr("width", width)
      .attr("height", height);

    const simulation = d3.forceSimulation(data.nodes)
      .force("link", d3.forceLink(data.links).id(d => d.id).distance(150))
      .force("charge", d3.forceManyBody().strength(-400))
      .force("center", d3.forceCenter(width / 2, height / 2));

    // Links
    const link = svg.append("g")
      .selectAll("line")
      .data(data.links)
      .join("line")
      .attr("stroke", "var(--cy-accent)")
      .attr("stroke-opacity", 0.6)
      .attr("stroke-width", 2);

    // Link labels
    const linkText = svg.append("g")
      .selectAll("text")
      .data(data.links)
      .join("text")
      .text(d => d.type)
      .attr("fill", "var(--cy-text)")
      .attr("font-size", "10px")
      .attr("text-anchor", "middle");

    // Nodes
    const node = svg.append("g")
      .selectAll("circle")
      .data(data.nodes)
      .join("circle")
      .attr("r", 15)
      .attr("fill", "var(--cy-primary)")
      .attr("stroke", "#fff")
      .attr("stroke-width", 1.5)
      .call(drag(simulation));

    // Node labels
    const text = svg.append("g")
      .selectAll("text")
      .data(data.nodes)
      .join("text")
      .text(d => d.id)
      .attr("x", 20)
      .attr("y", 4)
      .attr("fill", "var(--cy-primary)")
      .attr("font-family", "Share Tech Mono")
      .attr("font-size", "12px");

    simulation.on("tick", () => {
      link
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y);

      linkText
        .attr("x", d => (d.source.x + d.target.x) / 2)
        .attr("y", d => (d.source.y + d.target.y) / 2 - 5);

      node
        .attr("cx", d => d.x)
        .attr("cy", d => d.y);

      text
        .attr("x", d => d.x + 20)
        .attr("y", d => d.y + 4);
    });

    function drag(simulation) {
      function dragstarted(event) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        event.subject.fx = event.subject.x;
        event.subject.fy = event.subject.y;
      }
      function dragged(event) {
        event.subject.fx = event.x;
        event.subject.fy = event.y;
      }
      function dragended(event) {
        if (!event.active) simulation.alphaTarget(0);
        event.subject.fx = null;
        event.subject.fy = null;
      }
      return d3.drag()
        .on("start", dragstarted)
        .on("drag", dragged)
        .on("end", dragended);
    }
  }, [data]);

  return (
    <div style={{ width: '100%', height: '300px', backgroundColor: 'rgba(0,0,0,0.5)', border: '1px solid #222', boxSizing: 'border-box' }}>
      <svg ref={svgRef} style={{ width: '100%', height: '100%' }}></svg>
    </div>
  );
}

export default App;
