"""
backend/analysis/architecture.py
=================================
Dependency graph analysis module for System Sentience Core (SSC).

Responsibilities:
  - Parse Python import statements from raw source code strings
  - Build a directed dependency graph (NetworkX DiGraph) from file records
  - Compute structural graph statistics (centrality, cycles, coupling metrics)
  - Expose reusable, composable functions ready for:
      * Scikit-learn Random Forest feature extraction
      * Pandas-based statistical aggregation
      * PostgreSQL persistence via SQLAlchemy ORM

All public functions are pure (no global state) to maximise testability and
to allow safe concurrent use in a multi-threaded Flask environment.

Dependencies:
  pip install networkx
"""

from __future__ import annotations

import ast
import os
import re
from typing import Any

import networkx as nx

# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def parse_imports(
    source_code: str,
    module_path: str = "",
) -> tuple[list[str], list[str]]:
    """
    Extract import statements from a Python source file.

    Handles all three standard import forms:
      - ``import foo``
      - ``import foo.bar as baz``
      - ``from foo import bar, baz``
      - ``from .relative import something``   (converted to absolute if possible)

    The function attempts AST-based parsing first (accurate), then falls back to
    regex for files that contain syntax errors (e.g. Python 2 code in the repo).

    Parameters
    ----------
    source_code : str
        Raw UTF-8 string content of a Python source file.
    module_path : str
        Relative path of the file inside the repository
        (e.g. ``"src/utils/helpers.py"``). Used to resolve relative imports.

    Returns
    -------
    tuple[list[str], list[str]]
        A 2-tuple of:
          - ``raw_imports``  : Human-readable import lines as they appear in code.
          - ``dependencies`` : Normalised top-level module names imported.

    Examples
    --------
    >>> raw, deps = parse_imports("import os\\nfrom flask import Flask")
    >>> deps
    ['os', 'flask']
    """
    raw_imports: list[str] = []
    dependencies: list[str] = []

    # Derive the package prefix of the current file for relative import resolution
    package_prefix = _derive_package_prefix(module_path)

    # ------------------------------------------------------------------
    # Attempt 1: AST-based parsing (preferred – handles complex cases)
    # ------------------------------------------------------------------
    try:
        tree = ast.parse(source_code)
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    raw_imports.append(f"import {alias.name}")
                    # Only capture the top-level package name
                    dep = alias.name.split(".")[0]
                    if dep and dep not in dependencies:
                        dependencies.append(dep)

            elif isinstance(node, ast.ImportFrom):
                module_name = node.module or ""
                level = node.level  # Number of leading dots (relative imports)
                names = ", ".join(a.name for a in node.names)

                if level > 0:
                    # Relative import — attempt resolution to absolute module path
                    resolved = _resolve_relative_import(
                        package_prefix, level, module_name
                    )
                    dots = "." * level
                    raw_imports.append(f"from {dots}{module_name} import {names}")
                    dep = resolved.split(".")[0] if resolved else package_prefix
                else:
                    raw_imports.append(f"from {module_name} import {names}")
                    dep = module_name.split(".")[0] if module_name else ""

                if dep and dep not in dependencies:
                    dependencies.append(dep)

        return raw_imports, dependencies

    except SyntaxError:
        # ------------------------------------------------------------------
        # Attempt 2: Regex fallback for files with syntax errors
        # ------------------------------------------------------------------
        return _parse_imports_regex(source_code)


def build_dependency_graph(
    file_records: list[dict[str, Any]],
) -> nx.DiGraph:
    """
    Construct a directed dependency graph from a list of file records.

    Each *node* represents a Python module/file in the repository.
    Each *directed edge* ``(A → B)`` means "module A imports module B".

    Node attributes stored (useful for ML feature vectors and DB rows):
      - ``path``        : relative file path
      - ``name``        : file basename
      - ``size_bytes``  : file size in bytes
      - ``skipped``     : whether the file was skipped during fetching
      - ``in_degree``   : computed after graph construction (fan-in)
      - ``out_degree``  : computed after graph construction (fan-out)

    Parameters
    ----------
    file_records : list[dict[str, Any]]
        List of file record dicts as produced by ``routes._fetch_python_files``.
        Required keys per record: ``path``, ``name``, ``size_bytes``,
        ``skipped``, ``dependencies``.

    Returns
    -------
    nx.DiGraph
        A directed NetworkX graph. Nodes are module identifier strings derived
        from file paths (e.g. ``"src.utils.helpers"``).

    Notes
    -----
    Dependency edges to *external* third-party packages (those not present as
    nodes in the graph) are still recorded to preserve full coupling data.
    They are labelled with the edge attribute ``edge_type="external"``.
    """
    graph = nx.DiGraph()

    # ---- Step 1: Register all repository-internal modules as nodes --------
    # Build a lookup: top-level module name ➜ canonical module identifier
    # so we can distinguish internal vs external dependencies.
    internal_modules: dict[str, str] = {}

    for record in file_records:
        module_id = _path_to_module_id(record["path"])
        top_level = module_id.split(".")[0]

        graph.add_node(
            module_id,
            path=record["path"],
            name=record["name"],
            size_bytes=record.get("size_bytes", 0),
            skipped=record.get("skipped", False),
        )

        # Map top-level package name to its canonical module id
        # (first occurrence wins; handles multi-file packages correctly)
        if top_level not in internal_modules:
            internal_modules[top_level] = module_id

    # ---- Step 2: Add dependency edges ------------------------------------
    for record in file_records:
        if record.get("skipped"):
            continue  # No content, no edges

        source_module = _path_to_module_id(record["path"])

        for dep in record.get("dependencies", []):
            if dep in internal_modules:
                target_module = internal_modules[dep]
                # Avoid self-loops
                if source_module != target_module:
                    graph.add_edge(source_module, target_module, edge_type="internal")
            else:
                # External dependency node (stdlib / third-party)
                if not graph.has_node(dep):
                    graph.add_node(dep, path=None, name=dep, size_bytes=0, skipped=False)
                graph.add_edge(source_module, dep, edge_type="external")

    # ---- Step 3: Annotate nodes with degree information ------------------
    for node in graph.nodes:
        graph.nodes[node]["in_degree"] = graph.in_degree(node)
        graph.nodes[node]["out_degree"] = graph.out_degree(node)

    return graph


def get_graph_statistics(graph: nx.DiGraph) -> dict[str, Any]:
    """
    Compute a comprehensive set of graph-level statistics from a dependency graph.

    The returned dictionary is designed to map cleanly onto a PostgreSQL table
    (one row per repository analysis run) and to serve as a feature vector for
    downstream Scikit-learn models.

    Metrics included
    ----------------
    - Basic counts: nodes, edges, internal/external split
    - Cycle detection: presence and list of Simple Cycles (≤ 10 for brevity)
    - Connectivity: number of weakly connected components
    - Centrality: top-5 nodes by PageRank and by in-degree (most depended-upon)
    - Coupling metrics: average fan-in, average fan-out
    - Density: ratio of actual to possible edges

    Parameters
    ----------
    graph : nx.DiGraph
        The directed dependency graph returned by ``build_dependency_graph``.

    Returns
    -------
    dict[str, Any]
        A flat-ish dictionary of statistics. All values are JSON-serialisable
        (int, float, str, bool, list of primitives).

    Notes
    -----
    Cycle detection uses ``nx.simple_cycles`` which has exponential worst-case
    complexity. For very large graphs the result is capped at 100 cycles to
    avoid excessive computation time.
    """
    node_count: int = graph.number_of_nodes()
    edge_count: int = graph.number_of_edges()

    # Separate internal vs external edges
    internal_edges = [
        (u, v) for u, v, d in graph.edges(data=True) if d.get("edge_type") == "internal"
    ]
    external_edges = [
        (u, v) for u, v, d in graph.edges(data=True) if d.get("edge_type") == "external"
    ]

    # Internal-only subgraph for cycle detection (external nodes are leaves)
    internal_nodes = [n for n, d in graph.nodes(data=True) if d.get("path") is not None]
    internal_subgraph: nx.DiGraph = graph.subgraph(internal_nodes).copy()

    # Cycle detection — cap at 100 to bound computation
    MAX_CYCLES = 100
    cycles: list[list[str]] = []
    try:
        for cycle in nx.simple_cycles(internal_subgraph):
            cycles.append(cycle)
            if len(cycles) >= MAX_CYCLES:
                break
    except Exception:
        cycles = []

    has_cycles: bool = len(cycles) > 0

    # Weakly connected components
    wcc_count: int = nx.number_weakly_connected_components(graph) if node_count > 0 else 0

    # Graph density (normalised 0–1)
    density: float = nx.density(graph) if node_count > 1 else 0.0

    # Degree-based coupling metrics
    in_degrees = [graph.in_degree(n) for n in graph.nodes]
    out_degrees = [graph.out_degree(n) for n in graph.nodes]

    avg_fan_in: float = sum(in_degrees) / node_count if node_count else 0.0
    avg_fan_out: float = sum(out_degrees) / node_count if node_count else 0.0
    max_fan_in: int = max(in_degrees) if in_degrees else 0
    max_fan_out: int = max(out_degrees) if out_degrees else 0

    # Top-5 nodes by in-degree (most-imported / most-depended-upon)
    top_by_in_degree: list[str] = list(
        sorted(graph.nodes, key=lambda n: graph.in_degree(n), reverse=True)
    )[:5]  # type: ignore[index]

    # PageRank centrality — measures global structural importance
    try:
        pagerank: dict[str, float] = nx.pagerank(graph, alpha=0.85)
        top_by_pagerank = sorted(pagerank, key=pagerank.get, reverse=True)[:5]  # type: ignore[arg-type]
    except Exception:
        pagerank = {}
        top_by_pagerank = []

    return {
        # ----- Counts -----
        "node_count": node_count,
        "edge_count": edge_count,
        "internal_edge_count": len(internal_edges),
        "external_edge_count": len(external_edges),
        # ----- Cycles -----
        "has_cycles": has_cycles,
        "cycle_count": len(cycles),
        # Truncate cycle members to 5 per cycle for readability
        "cycles_sample": [list(c)[:5] for c in list(cycles)[:10]],  # type: ignore[index]
        # ----- Connectivity -----
        "weakly_connected_components": wcc_count,
        "density": float(round(density, 6)),
        # ----- Coupling -----
        "avg_fan_in": float(round(avg_fan_in, 4)),
        "avg_fan_out": float(round(avg_fan_out, 4)),
        "max_fan_in": max_fan_in,
        "max_fan_out": max_fan_out,
        # ----- Centrality -----
        "top_nodes_by_in_degree": top_by_in_degree,
        "top_nodes_by_pagerank": top_by_pagerank,
    }


def graph_to_db_records(
    graph: nx.DiGraph,
    repository_id: str,
) -> dict[str, list[dict[str, Any]]]:
    """
    Serialise the dependency graph into flat record dictionaries suitable
    for direct insertion into a relational database (e.g. via SQLAlchemy).

    Produces two record sets mirroring a normalised PostgreSQL schema:

    ``nodes`` table columns:
      id (derived from module path), repository_id, module_id, path, name,
      size_bytes, in_degree, out_degree

    ``edges`` table columns:
      repository_id, source_module_id, target_module_id, edge_type

    Parameters
    ----------
    graph : nx.DiGraph
        The dependency graph as returned by ``build_dependency_graph``.
    repository_id : str
        A unique identifier for the repository analysis run
        (UUID or composite key). Used as a foreign key in DB records.

    Returns
    -------
    dict[str, list[dict[str, Any]]]
        ``{"nodes": [...], "edges": [...]}``
    """
    node_records = [
        {
            "repository_id": repository_id,
            "module_id": node_id,
            "path": data.get("path"),
            "name": data.get("name"),
            "size_bytes": data.get("size_bytes", 0),
            "in_degree": data.get("in_degree", graph.in_degree(node_id)),
            "out_degree": data.get("out_degree", graph.out_degree(node_id)),
        }
        for node_id, data in graph.nodes(data=True)
    ]

    edge_records = [
        {
            "repository_id": repository_id,
            "source_module_id": source,
            "target_module_id": target,
            "edge_type": data.get("edge_type", "unknown"),
        }
        for source, target, data in graph.edges(data=True)
    ]

    return {"nodes": node_records, "edges": edge_records}


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------


def _path_to_module_id(file_path: str) -> str:
    """
    Convert a repository-relative file path to a dot-separated module identifier.

    Examples
    --------
    >>> _path_to_module_id("src/utils/helpers.py")
    'src.utils.helpers'
    >>> _path_to_module_id("main.py")
    'main'
    """
    # Normalise path separators, strip leading slashes, remove .py extension
    normalised: str = file_path.replace("\\", "/").lstrip("/")
    if normalised.endswith(".py"):
        normalised = normalised.removesuffix(".py")
    # Replace directory separators with dots
    return normalised.replace("/", ".")


def _derive_package_prefix(module_path: str) -> str:
    """
    Determine the package context of a file for relative import resolution.

    Parameters
    ----------
    module_path : str
        Repository-relative file path, e.g. ``"src/utils/helpers.py"``.

    Returns
    -------
    str
        Dot-separated package prefix, e.g. ``"src.utils"``.
        Returns an empty string for top-level files.
    """
    parts: list[str] = module_path.replace("\\", "/").split("/")
    # Drop the filename; join remaining directory parts with dots
    package_parts: list[str] = list(parts)[: len(parts) - 1]  # type: ignore[index]
    return ".".join(package_parts)


def _resolve_relative_import(
    package_prefix: str, level: int, module_name: str
) -> str:
    """
    Convert a relative import to an absolute module identifier.

    Parameters
    ----------
    package_prefix : str
        Dot-separated package of the importing file (e.g. ``"src.utils"``).
    level : int
        Number of leading dots in the relative import (``from .foo`` → 1).
    module_name : str
        The module portion after the dots (may be empty for ``from . import x``).

    Returns
    -------
    str
        Absolute module identifier, or the unmodified ``module_name`` if
        resolution fails (e.g. the file is at the root of the package).

    Examples
    --------
    >>> _resolve_relative_import("src.utils", 1, "helpers")
    'src.utils.helpers'
    >>> _resolve_relative_import("src.utils", 2, "models")
    'src.models'
    """
    parts: list[str] = package_prefix.split(".") if package_prefix else []
    # Each dot level means "go up one package"
    go_up = level - 1
    if go_up >= len(parts):
        # Can't resolve beyond the root; return raw module name
        return module_name

    base_parts: list[str] = list(parts)[: len(parts) - go_up]  # type: ignore[index]
    if module_name:
        base_parts.append(module_name)
    return ".".join(base_parts)


def _parse_imports_regex(source_code: str) -> tuple[list[str], list[str]]:
    """
    Regex-based import parser used as a fallback when AST parsing fails.

    Handles ``import X``, ``import X as Y``, ``from X import ...`` patterns.
    Less accurate than AST for multi-line imports but robust against syntax errors.

    Parameters
    ----------
    source_code : str
        Raw source code that could not be parsed by ``ast.parse``.

    Returns
    -------
    tuple[list[str], list[str]]
        Same structure as ``parse_imports``:
        ``(raw_import_lines, normalised_dependency_names)``.
    """
    raw_imports: list[str] = []
    dependencies: list[str] = []

    # Match "import foo" or "import foo.bar as baz"
    import_re = re.compile(r"^\s*import\s+([\w\.]+)", re.MULTILINE)
    # Match "from foo[.bar] import ..."
    from_re = re.compile(r"^\s*from\s+(\.*)(\w[\w\.]*)\s+import\s+", re.MULTILINE)

    for match in import_re.finditer(source_code):
        module = match.group(1)
        raw_imports.append(f"import {module}")
        dep = module.split(".")[0]
        if dep and dep not in dependencies:
            dependencies.append(dep)

    for match in from_re.finditer(source_code):
        dots, module = match.group(1), match.group(2)
        raw_imports.append(f"from {dots}{module} import ...")
        dep = module.split(".")[0]
        if dep and dep not in dependencies:
            dependencies.append(dep)

    return raw_imports, dependencies


# ---------------------------------------------------------------------------
# Demonstration / integration smoke-test
# ---------------------------------------------------------------------------

def _demo() -> None:
    """
    Minimal end-to-end demonstration showing how routes.py data flows into
    this analysis module. Run directly:  python -m backend.analysis.architecture
    """
    print("=== SSC Dependency Graph – Demo ===\n")

    # Simulated file records (as produced by routes._fetch_python_files)
    mock_file_records: list[dict[str, Any]] = [
        {
            "path": "app/main.py",
            "name": "main.py",
            "size_bytes": 1024,
            "skipped": False,
            "skip_reason": None,
            "raw_imports": ["from app.routes import create_app"],
            "dependencies": ["app", "os", "sys"],
        },
        {
            "path": "app/routes.py",
            "name": "routes.py",
            "size_bytes": 2048,
            "skipped": False,
            "skip_reason": None,
            "raw_imports": ["from flask import Flask", "from app.models import User"],
            "dependencies": ["flask", "app"],
        },
        {
            "path": "app/models.py",
            "name": "models.py",
            "size_bytes": 512,
            "skipped": False,
            "skip_reason": None,
            "raw_imports": ["from sqlalchemy import Column", "import datetime"],
            "dependencies": ["sqlalchemy", "datetime"],
        },
        {
            "path": "app/utils.py",
            "name": "utils.py",
            "size_bytes": 256,
            "skipped": False,
            "skip_reason": None,
            "raw_imports": ["import re", "import os"],
            "dependencies": ["re", "os"],
        },
    ]

    # Parse imports from a code snippet
    sample_code = """
import os
import sys
from flask import Flask, request
from .utils import helper_function
from ..models import User
"""
    raw, deps = parse_imports(sample_code, module_path="app/api/routes.py")
    print("Parsed imports from sample snippet:")
    for r in raw:
        print(f"  {r}")
    print(f"Resolved dependencies: {deps}\n")

    # Build graph
    graph = build_dependency_graph(mock_file_records)
    print(f"Graph built — nodes: {graph.number_of_nodes()}, edges: {graph.number_of_edges()}")
    print("Nodes:", list(graph.nodes))
    print("Edges:", list(graph.edges(data='edge_type')))
    print()

    # Statistics
    stats = get_graph_statistics(graph)
    print("Graph statistics:")
    for key, value in stats.items():
        print(f"  {key}: {value}")
    print()

    # DB records
    db_records = graph_to_db_records(graph, repository_id="demo-repo-001")
    print(f"DB node records: {len(db_records['nodes'])}")
    print(f"DB edge records: {len(db_records['edges'])}")
    print("\n=== Demo complete ===")


if __name__ == "__main__":
    _demo()
