/**
 * services/api.js
 * ---------------
 * Axios-based client for the SSC Flask backend.
 *
 * All requests hit the Flask dev server at :5000.
 * In production, set VITE_API_BASE_URL in a .env file.
 */

import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000';

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 120_000,          // GitHub API fetches can be slow
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Check whether the Flask backend is reachable.
 * @returns {Promise<{status: string}>}
 */
export async function healthCheck() {
  const { data } = await client.get('/api/health');
  return data;
}

/**
 * Submit a GitHub repository URL for dependency analysis.
 *
 * @param {string} repoUrl         - Full GitHub URL, e.g. "https://github.com/psf/requests"
 * @param {number} maxFileSizeKb   - Skip files larger than this (default 500)
 * @returns {Promise<AnalysisResult>}
 */
export async function analyzeRepository(repoUrl, maxFileSizeKb = 500) {
  const { data } = await client.post('/api/analyze', {
    repo_url: repoUrl,
    max_file_size_kb: maxFileSizeKb,
  });
  return data;
}

/**
 * @typedef {Object} AnalysisResult
 * @property {string}           status
 * @property {RepositoryMeta}   repository
 * @property {FileRecord[]}     files
 * @property {GraphStatistics}  graph_statistics
 */

/**
 * @typedef {Object} RepositoryMeta
 * @property {string} owner
 * @property {string} name
 * @property {string} full_name
 * @property {string|null} description
 * @property {string} default_branch
 * @property {string} html_url
 * @property {number} stars
 * @property {string|null} language
 */

/**
 * @typedef {Object} FileRecord
 * @property {string}   path
 * @property {string}   name
 * @property {number}   size_bytes
 * @property {boolean}  skipped
 * @property {string[]} raw_imports
 * @property {string[]} dependencies
 */

/**
 * @typedef {Object} GraphStatistics
 * @property {number}   node_count
 * @property {number}   edge_count
 * @property {number}   internal_edge_count
 * @property {number}   external_edge_count
 * @property {boolean}  has_cycles
 * @property {number}   cycle_count
 * @property {string[][]} cycles_sample
 * @property {number}   weakly_connected_components
 * @property {number}   density
 * @property {number}   avg_fan_in
 * @property {number}   avg_fan_out
 * @property {number}   max_fan_in
 * @property {number}   max_fan_out
 * @property {string[]} top_nodes_by_in_degree
 * @property {string[]} top_nodes_by_pagerank
 */

/**
 * Submit an analysis result to the AI remediation playbook endpoint.
 *
 * @param {AnalysisResult} analysisPayload  - The full result from analyzeRepository()
 * @returns {Promise<RemediationPlaybook>}
 */
export async function remediateAnalysis(analysisPayload) {
  const { data } = await client.post('/api/remediate', analysisPayload);
  return data;
}

/**
 * @typedef {Object} RemediationPlaybook
 * @property {string}   status
 * @property {Object}   playbook
 * @property {string}   playbook.issue_description
 * @property {string}   playbook.refactored_code
 * @property {string[]} playbook.refactoring_steps
 * @property {string}   playbook.projected_ssi_impact
 */
