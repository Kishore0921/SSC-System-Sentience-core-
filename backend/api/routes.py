"""
backend/api/routes.py
=====================
Flask API routing layer for System Sentience Core (SSC).

Responsibilities:
  - Accept GitHub repository URLs via a POST endpoint
  - Fetch repository file tree and code content via the GitHub API (PyGithub)
  - Validate inputs and surface meaningful error responses
  - Delegate parsed file data to the analysis layer (architecture.py)
  - Return structured JSON results suitable for downstream ML and DB persistence

Dependencies:
  pip install flask PyGithub networkx
"""
from __future__ import annotations
from flask_cors import CORS  # type: ignore
import os
import re
from typing import Any

from dotenv import load_dotenv  # type: ignore
from flask import Flask, jsonify, request, Response  # type: ignore
from github import Github, GithubException, UnknownObjectException  # type: ignore

# Internal analysis layer – must live at backend/analysis/architecture.py
from ..analysis.architecture import (  # type: ignore
    build_dependency_graph,
    get_graph_statistics,
    parse_imports,
)

# ---------------------------------------------------------------------------
# Module-level configuration
# ---------------------------------------------------------------------------

env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env')
load_dotenv(dotenv_path=env_path)  # Load variables from backend/.env into os.environ

GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")

# Ready-to-use auth headers for raw requests calls (e.g. requests.get(..., headers=GITHUB_HEADERS))
GITHUB_HEADERS = {
    "Authorization": f"token {GITHUB_TOKEN}",
    "Accept": "application/vnd.github+json",
}

# ---------------------------------------------------------------------------
# Application factory
# ---------------------------------------------------------------------------

def create_app(github_token: str | None = None) -> Flask:
    """
    Create and configure the Flask application.

    Parameters
    ----------
    github_token : str | None
        A GitHub personal access token used to authenticate API calls.
        Falls back to the ``GITHUB_TOKEN`` environment variable if None.
        Using an authenticated token greatly increases the API rate limit
        (5 000 req/hr vs 60 req/hr for unauthenticated calls).

    Returns
    -------
    Flask
        A configured Flask application instance ready to be run or tested.
    """
    app = Flask(__name__)
    CORS(app)  # Enable Cross-Origin Resource Sharing for all routes

    # Resolve token: argument > environment variable > None (unauthenticated)
    token = github_token or os.getenv("GITHUB_TOKEN")
    app.config["GITHUB_TOKEN"] = token

    # Register all route blueprints / handlers
    _register_routes(app)

    return app


# ---------------------------------------------------------------------------
# Route registration
# ---------------------------------------------------------------------------

def _register_routes(app: Flask) -> None:
    """Attach all URL rules to the given Flask app."""

    # ------------------------------------------------------------------
    # Health check
    # ------------------------------------------------------------------
    @app.get("/api/health")
    def health_check() -> tuple[Response, int]:
        """
        GET /api/health

        Simple liveness probe used by orchestrators and monitoring tools.

        Returns
        -------
        JSON
            ``{"status": "ok"}`` with HTTP 200.
        """
        return jsonify({"status": "ok"}), 200

    # ------------------------------------------------------------------
    # Repository analysis endpoint
    # ------------------------------------------------------------------
    @app.post("/api/analyze")
    def analyze_repository() -> tuple[Response, int]:
        """
        POST /api/analyze

        Accepts a GitHub repository URL, fetches its Python source files,
        parses all import statements, builds a dependency graph, and returns
        a structured JSON payload containing:

          - Repository metadata (name, owner, description, default branch)
          - Per-file details (path, raw imports, resolved dependency edges)
          - Graph statistics (node count, edge count, cycle information)

        Request Body (JSON)
        -------------------
        {
          "repo_url": "https://github.com/<owner>/<repo>",
          "max_file_size_kb": 500   // optional, default 500
        }

        Response 200 (JSON)
        -------------------
        {
          "status": "success",
          "repository": { ... },       // metadata
          "files": [ ... ],            // per-file analysis records
          "graph_statistics": { ... }  // aggregate graph metrics
        }

        Response 4xx / 5xx (JSON)
        --------------------------
        {
          "status": "error",
          "message": "<human-readable description>"
        }
        """
        # ---- 1. Parse and validate request body ---------------------------
        body = request.get_json(silent=True)
        if not body:
            return _error("Request body must be valid JSON.", 400)

        repo_url: str = body.get("repo_url", "").strip()
        max_file_size_kb: int = int(body.get("max_file_size_kb", 500))

        if not repo_url:
            return _error("'repo_url' is required.", 400)

        owner, repo_name = _parse_github_url(repo_url)
        if owner is None or repo_name is None:
            return _error(
                f"Invalid GitHub repository URL: '{repo_url}'. "
                "Expected format: https://github.com/<owner>/<repo>",
                400,
            )

        # ---- 2. Authenticate with GitHub API ------------------------------
        token: str | None = app.config.get("GITHUB_TOKEN")
        gh = Github(token) if token else Github()

        try:
            repo = gh.get_repo(f"{owner}/{repo_name}")
        except UnknownObjectException:
            return _error(
                f"Repository '{owner}/{repo_name}' not found or is private.", 404
            )
        except GithubException as exc:
            return _error(
                f"GitHub API error while accessing repository: {exc.data}", 502
            )

        # ---- 3. Fetch all Python source files from the default branch -----
        try:
            file_records = _fetch_python_files(repo, max_file_size_kb)
        except GithubException as exc:
            return _error(
                f"GitHub API error while reading repository contents: {exc.data}", 502
            )

        if not file_records:
            return _error(
                "No Python (.py) files found in the repository.", 422
            )

        # ---- 4. Build the dependency graph via the analysis layer ---------
        graph = build_dependency_graph(file_records)
        stats = get_graph_statistics(graph)

        # ---- 5. Assemble and return the response payload ------------------
        repository_meta: dict[str, Any] = {
            "owner": owner,
            "name": repo_name,
            "full_name": repo.full_name,
            "description": repo.description,
            "default_branch": repo.default_branch,
            "html_url": repo.html_url,
            "stars": repo.stargazers_count,
            "language": repo.language,
        }

        return (
            jsonify(
                {
                    "status": "success",
                    "repository": repository_meta,
                    "files": file_records,
                    "graph_statistics": stats,
                }
            ),
            200,
        )


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------

def _parse_github_url(url: str) -> tuple[str | None, str | None]:
    """
    Extract the owner and repository name from a GitHub HTTPS URL.

    Handles both trailing-slash variants and optional ``.git`` suffixes.

    Parameters
    ----------
    url : str
        Raw URL string, e.g. ``https://github.com/psf/requests`` or
        ``https://github.com/psf/requests.git``.

    Returns
    -------
    tuple[str | None, str | None]
        ``(owner, repo_name)`` on success, ``(None, None)`` on failure.
    """
    pattern = r"^https?://github\.com/([^/]+)/([^/]+?)(?:\.git)?/?$"
    match = re.match(pattern, url, re.IGNORECASE)
    if not match:
        return None, None
    return match.group(1), match.group(2)


def _fetch_python_files(repo: Any, max_file_size_kb: int) -> list[dict[str, Any]]:
    """
    Recursively walk the repository's default branch and collect all Python
    source files under the size threshold.

    For each file we store:
      - ``path``        : relative path inside the repository
      - ``name``        : file basename
      - ``size_bytes``  : size reported by the GitHub API
      - ``raw_imports`` : list of raw import strings parsed from the source
      - ``dependencies``: list of module names that this file imports

    Parameters
    ----------
    repo : github.Repository.Repository
        An authenticated PyGithub ``Repository`` object.
    max_file_size_kb : int
        Files larger than this threshold (in kilobytes) are skipped to avoid
        hitting GitHub API payload limits.

    Returns
    -------
    list[dict[str, Any]]
        A list of file record dictionaries ready for graph construction and
        eventual persistence in a relational database.

    Raises
    ------
    github.GithubException
        Re-raised if the GitHub API returns an unexpected error.
    """
    max_bytes = max_file_size_kb * 1024
    file_records: list[dict[str, Any]] = []

    # Use the Git Trees API with ``recursive=True`` for a single API call
    # instead of walking directory-by-directory (saves rate-limit budget).
    tree = repo.get_git_tree(repo.default_branch, recursive=True)

    for item in tree.tree:
        if item.type != "blob":
            continue  # Skip directories and submodules
        if not item.path.endswith(".py"):
            continue  # Only Python source files
        if item.size and item.size > max_bytes:
            # File is too large; record it but skip content fetching
            file_records.append(
                {
                    "path": item.path,
                    "name": os.path.basename(item.path),
                    "size_bytes": item.size,
                    "skipped": True,
                    "skip_reason": f"File exceeds {max_file_size_kb} KB limit",
                    "raw_imports": [],
                    "dependencies": [],
                }
            )
            continue

        # Fetch decoded file content
        content_file = repo.get_contents(item.path)
        try:
            source_code: str = content_file.decoded_content.decode("utf-8", errors="replace")
        except Exception:
            # If decoding fails, record the file with empty import data
            file_records.append(
                {
                    "path": item.path,
                    "name": os.path.basename(item.path),
                    "size_bytes": item.size,
                    "skipped": True,
                    "skip_reason": "Unable to decode file content",
                    "raw_imports": [],
                    "dependencies": [],
                }
            )
            continue

        raw_imports, dependencies = parse_imports(source_code, module_path=item.path)

        file_records.append(
            {
                "path": item.path,
                "name": os.path.basename(item.path),
                "size_bytes": item.size,
                "skipped": False,
                "skip_reason": None,
                "raw_imports": raw_imports,
                "dependencies": dependencies,
            }
        )

    return file_records


def _error(message: str, status_code: int) -> tuple[Response, int]:
    """
    Build a standardised JSON error response.

    Parameters
    ----------
    message : str
        Human-readable description of the error.
    status_code : int
        HTTP status code (e.g. 400, 404, 502).

    Returns
    -------
    tuple[Response, int]
        A Flask JSON response tuple ready to be returned from a view function.
    """
    return jsonify({"status": "error", "message": message}), status_code


# ---------------------------------------------------------------------------
# Development entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    # Running directly: python -m backend.api.routes
    # In production use a proper WSGI server such as Gunicorn or uWSGI.
    app = create_app()
    app.run(debug=True, host="0.0.0.0", port=5000)
