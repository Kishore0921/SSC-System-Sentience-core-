"""Remediation playbook generation for SSC — powered by Google Gemini.

Gemini's API is accessible via the OpenAI compatibility layer.
Uses GEMINI_API_KEY environment variable.

Available models: gemini-2.5-flash, gemini-2.5-pro, gemini-2.0-flash
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, Optional

import openai  # type: ignore


def _truncate_payload(payload: str, max_chars: int = 18_000) -> str:
    """Truncate a JSON payload to a safe size for prompt injection."""
    if len(payload) <= max_chars:
        return payload
    suffix = "\n... (payload truncated for prompt size) ..."
    return payload[: max_chars - len(suffix)] + suffix  # type: ignore


def _cleanup_response_text(text: str) -> str:
    """Strip markdown fences from model response if present."""
    stripped = text.strip()
    if stripped.startswith("```"):
        lines = stripped.splitlines()
        if lines[0].startswith("```"):
            lines = lines[1:]  # type: ignore
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]  # type: ignore
        stripped = "\n".join(lines)
    return stripped.strip()


def generate_remediation_playbook(
    analysis_output: Dict[str, Any],
    *,
    model: str = "gemini-2.5-flash",
    gemini_api_key: Optional[str] = None,
    max_output_tokens: int = 8192,
    timeout: int = 60,
) -> Dict[str, Any]:
    """Generate an AI-powered remediation playbook using OpenRouter.

    Parameters
    ----------
    analysis_output : dict
        The core SSC JSON output (graph stats, file records, etc.).
    model : str
        Gemini model name. Defaults to ``"gemini-2.5-flash"``.
    gemini_api_key : str | None
        API key override. Falls back to ``GEMINI_API_KEY`` env var.
    max_output_tokens : int
        Maximum tokens for the response.
    timeout : int
        Request timeout in seconds.

    Returns
    -------
    dict
        Keys: ``issue_description``, ``refactored_code``,
        ``refactoring_steps``, ``projected_ssi_impact``.

    Raises
    ------
    RuntimeError
        If the API key is missing or the request fails.
    ValueError
        If the response is not valid JSON or missing required keys.
    """
    api_key = gemini_api_key or os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "Missing Gemini API key. Set the GEMINI_API_KEY "
            "environment variable or pass gemini_api_key."
        )

    # Gemini API is accessible via OpenAI SDK compatibility layer
    client = openai.OpenAI(
        api_key=api_key,
        base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
    )

    analysis_json = json.dumps(analysis_output, indent=2, ensure_ascii=False)
    analysis_json = _truncate_payload(analysis_json)

    system_prompt = (
        "You are an expert software engineer focused on actionable refactoring. "
        "You will receive a JSON payload with architectural analysis of a Python codebase. "
        "Respond with ONLY a single valid JSON object — no markdown fences, no extra text. "
        "The JSON must have exactly these four keys: "
        "issue_description (string), "
        "refactored_code (string — a Python code snippet), "
        "refactoring_steps (array of strings), "
        "projected_ssi_impact (string). "
        "If you cannot provide a remediation, return a JSON object where each value "
        "is an empty string or empty array."
    )

    user_prompt = (
        "Here is the SSC analysis output (JSON):\n"
        f"{analysis_json}\n\n"
        "Generate a remediation playbook as described."
    )

    try:
        response = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            max_tokens=max_output_tokens,
            temperature=0.2,
            timeout=timeout,
        )
    except Exception as exc:
        raise RuntimeError(f"Failed to query Gemini: {exc}") from exc

    content = response.choices[0].message.content or ""
    content = _cleanup_response_text(content)

    try:
        parsed = json.loads(content)
    except json.JSONDecodeError as exc:
        raise ValueError(
            "Model response was not valid JSON. "
            f"Raw content: {content[:500]}"  # type: ignore
        ) from exc

    required_keys = {
        "issue_description",
        "refactored_code",
        "refactoring_steps",
        "projected_ssi_impact",
    }
    if not required_keys.issubset(parsed.keys()):
        missing = required_keys - set(parsed.keys())
        raise ValueError(
            f"Response missing required keys: {sorted(missing)}. "
            f"Got: {sorted(parsed.keys())}"
        )

    return parsed
