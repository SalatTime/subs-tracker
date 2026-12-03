#!/usr/bin/env python3
"""Embed only the public release-certificate SHA-1 in generated app HTML."""
import re
import sys
from pathlib import Path

META = re.compile(r'<meta\s+name="lopyra-google-signing-sha1"\s+content="[^"]*"\s*/?>', re.I)


def patch(path: Path, fingerprint: str) -> bool:
    if not re.fullmatch(r"(?:[A-Fa-f0-9]{2}:){19}[A-Fa-f0-9]{2}", fingerprint):
        raise ValueError("Signing SHA-1 must be a 20-byte colon-separated fingerprint.")
    if not path.is_file():
        raise FileNotFoundError(f"Generated web asset not found: {path}")
    content = path.read_text(encoding="utf-8")
    tag = f'<meta name="lopyra-google-signing-sha1" content="{fingerprint.upper()}">'
    if META.search(content):
        updated = META.sub(tag, content, count=1)
    elif "</head>" in content:
        updated = content.replace("</head>", "  " + tag + "\n</head>", 1)
    else:
        raise ValueError("Generated HTML has no </head> insertion point.")
    if updated != content:
        path.write_text(updated, encoding="utf-8")
    return updated != content


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("Usage: patch-google-diagnostics.py generated-index.html SHA1")
    patch(Path(sys.argv[1]), sys.argv[2])
    print("Embedded release certificate SHA-1 diagnostic metadata (fingerprint only).")


if __name__ == "__main__":
    main()
