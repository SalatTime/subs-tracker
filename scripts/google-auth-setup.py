#!/usr/bin/env python3
"""Configure Lopyra's public Google Web OAuth client ID in the app shell."""
import html
import os
import re
import sys
from pathlib import Path

CLIENT_ID = re.compile(r"^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$")
META = re.compile(r'(<meta\s+name="lopyra-google-web-client-id"\s+content=")[^"]*("\s*/?>)')


def configure(index: Path, client_id: str) -> bool:
    if not index.is_file():
        raise FileNotFoundError(f"index.html not found: {index}")
    value = client_id.strip()
    if value and not CLIENT_ID.fullmatch(value):
        raise ValueError("GOOGLE_WEB_CLIENT_ID is not a valid Google Web OAuth client ID.")
    content = index.read_text(encoding="utf-8")
    matches = list(META.finditer(content))
    if len(matches) != 1:
        raise ValueError("Expected exactly one Google OAuth client ID meta tag.")
    replacement = matches[0].group(1) + html.escape(value, quote=True) + matches[0].group(2)
    updated = META.sub(lambda _: replacement, content, count=1)
    if updated != content:
        index.write_text(updated, encoding="utf-8")
    return bool(value)


def main() -> None:
    if len(sys.argv) != 3 or sys.argv[1] != "configure":
        raise SystemExit("Usage: google-auth-setup.py configure index.html")
    enabled = configure(Path(sys.argv[2]), os.environ.get("GOOGLE_WEB_CLIENT_ID", ""))
    print("Google OAuth Web client configured." if enabled else
          "Google sign-in left disabled: GOOGLE_WEB_CLIENT_ID is empty.")


if __name__ == "__main__":
    main()
