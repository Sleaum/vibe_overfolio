"""Chaque code d'erreur de l'API a sa traduction dans la rubrique apiErrors du site (CLAUDE.md)."""
import ast
import json
import re
import unittest
from pathlib import Path

from django.test import SimpleTestCase

BACKEND = Path(__file__).resolve().parent.parent
FRENCH = BACKEND.parent / "frontend" / "src" / "i18n" / "fr.json"
CODE = re.compile(r"[a-z]+(?:_[a-z]+)+")


def _strings(node):
    """Textes possibles d'une expression : "code", ou les deux branches de « "a" if … else "b" »."""
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return [node.value]
    if isinstance(node, ast.IfExp):
        return _strings(node.body) + _strings(node.orelse)
    return []


def error_codes():
    """
    Codes passés en deuxième argument (ou en `code=`) à error_response() et aux erreurs (SheetNotFound(…),
    GoogleAuthError(…)…), et codes rangés dans un tuple (WINDOWS de profiles/views.py : (240, 12, "invalid_…")).
    """
    codes = set()
    for path in BACKEND.rglob("*.py"):
        if path.name.startswith("tests") or "migrations" in path.parts:
            continue
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Call):
                name = getattr(node.func, "id", getattr(node.func, "attr", ""))
                if name == "error_response" or name[:1].isupper():
                    args = node.args[1:2] + [k.value for k in node.keywords if k.arg == "code"]
                    codes |= {text for arg in args for text in _strings(arg) if CODE.fullmatch(text)}
            elif isinstance(node, ast.Tuple):
                codes |= {text for item in node.elts for text in _strings(item) if text.startswith("invalid_")}
    return codes


@unittest.skipUnless(FRENCH.exists(), "frontend absent (image Docker du backend)")
class ErrorCodesTests(SimpleTestCase):
    def test_every_code_is_translated(self):
        translated = set(json.loads(FRENCH.read_text(encoding="utf-8"))["apiErrors"])
        codes = error_codes()
        self.assertIn("invalid_volatility_months", codes)  # la recherche trouve aussi les codes rangés dans un tuple
        self.assertIn("sheet_not_found_by_name", codes)  # et ceux choisis par une condition
        self.assertEqual(sorted(codes - translated), [])
