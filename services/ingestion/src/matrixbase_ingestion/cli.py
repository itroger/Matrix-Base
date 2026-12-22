"""CLI entrypoint for MatrixBase ingestion."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .pipeline import build_manifest_revisions, submit_revisions


def main(argv: list[str] | None = None) -> int:
    os.environ.setdefault("NO_PROXY", "127.0.0.1,localhost")
    os.environ.setdefault("no_proxy", "127.0.0.1,localhost")

    parser = argparse.ArgumentParser(
        prog="matrixbase-ingestion",
        description="Normalize verified evidence manifests (GPU, AI model, or benchmark) and submit pending revisions.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    submit_cmd = sub.add_parser(
        "submit",
        help="Normalize one or more GPU, AI model, or benchmark manifest JSON files and submit pending revisions to the API.",
    )
    submit_cmd.add_argument(
        "manifests",
        nargs="+",
        type=Path,
        help="Path(s) to evidence manifest JSON file(s)",
    )
    submit_cmd.add_argument(
        "--api-url",
        default=os.environ.get("API_BASE_URL", "http://127.0.0.1:3080"),
        help="MatrixBase API base URL",
    )
    submit_cmd.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and print normalized payloads without calling the API",
    )

    args = parser.parse_args(argv)
    if args.command == "submit":
        bundles = [
            build_manifest_revisions(json.loads(path.read_text(encoding="utf-8")))
            for path in args.manifests
        ]
        if args.dry_run:
            output = bundles[0] if len(bundles) == 1 else bundles
            print(json.dumps(output, indent=2))
            return 0

        token = os.environ.get("INGESTION_TOKEN", "").strip()
        if not token:
            print(
                "INGESTION_TOKEN environment variable is required for live submission",
                file=sys.stderr,
            )
            return 1

        results = []
        for bundle in bundles:
            created = submit_revisions(
                bundle["revisions"],
                api_base_url=args.api_url,
                bearer_token=token,
            )
            results.append(
                {
                    "ids": bundle["ids"],
                    "submittedCount": len(created),
                    "revisionIds": [item["id"] for item in created],
                }
            )
        print(json.dumps(results[0] if len(results) == 1 else results, indent=2))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
