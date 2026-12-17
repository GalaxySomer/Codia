"""Formatiert Python-Code mit black (Codia, Feature „format“). Ausgabe: eine Zeile \x1e{json}."""
import json
import sys


def main():
    src = open(sys.argv[1], encoding="utf-8").read()
    width = int(sys.argv[2]) if len(sys.argv) > 2 else 88
    try:
        import black
    except ImportError:
        print("\x1e" + json.dumps({"missing": "black"}))
        return
    try:
        out = black.format_str(src, mode=black.Mode(line_length=width))
    except black.NothingChanged:
        out = src
    except Exception as e:
        msg = str(e).strip().splitlines()[0] if str(e).strip() else type(e).__name__
        print("\x1e" + json.dumps({"error": msg[:300]}))
        return
    print("\x1e" + json.dumps({"code": out}))


main()
