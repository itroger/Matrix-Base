"""CLI entrypoint for MatrixBase ingestion."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .pipeline import build_gpu_revisions, submit_revisions


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="matrixbase-ingestion",
        description="Normalize verified hardware evidence manifests and submit pending revisions.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    submit_cmd = sub.add_parser(
        "submit",
        help="Normalize a GPU manifest JSON file and submit pending revisions to the API.",
    )
    submit_cmd.add_argument("manifest", type=Path, help="Path to GPU manifest JSON file")
    submit_cmd.add_argument(
        "--api-url",
        default=os.environ.get("API_BASE_URL", "http://127.0.0.1:4000"),
        help="MatrixBase API base URL",
    )
    submit_cmd.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and print normalized payloads without calling the API",
    )

    args = parser.parse_args(argv)
    if args.command == "submit":
        manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
        bundle = build_gpu_revisions(manifest)
        if args.dry_run:
            print(json.dumps(bundle, indent=2))
            return 0

        token = os.environ.get("INGESTION_TOKEN", "").strip()
        if not token:
            print(
                "INGESTION_TOKEN environment variable is required for live submission",
                file=sys.stderr,
            )
            return 1

        created = submit_revisions(
            bundle["revisions"],
            api_base_url=args.api_url,
            bearer_token=token,
        )
        print(
            json.dumps(
                {
                    "ids": bundle["ids"],
                    "submittedCount": len(created),
                    "revisionIds": [item["id"] for item in created],
                },
                indent=2,
            )
        )
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
