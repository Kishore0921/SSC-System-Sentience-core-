"""Application entry point that wires in all API blueprints.

This module exists to avoid modifying the existing core routing module
(`backend.api.routes`) while still allowing new endpoints (like the remediation
blueprint) to be registered.

Run with:
    python -m backend.api.app

The `backend.api.routes` module is still runnable directly and remains untouched.
"""

from __future__ import annotations

from .routes import create_app  # type: ignore
from .remediation_routes import remediation_bp  # type: ignore


def _log_registered_routes(app) -> None:
    """Print the list of registered HTTP routes to the console."""

    routes = sorted(
        (rule.rule, ",".join(sorted(rule.methods - {"HEAD", "OPTIONS"})))
        for rule in app.url_map.iter_rules()
    )

    print("\nRegistered routes:")
    for path, methods in routes:
        print(f"  {methods:10}  {path}")


def main() -> None:
    app = create_app()
    app.register_blueprint(remediation_bp)

    # Display the endpoints available for debugging/confirmation.
    _log_registered_routes(app)

    app.run(debug=True, host="0.0.0.0", port=5000)


if __name__ == "__main__":
    main()
