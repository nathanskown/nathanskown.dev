"""Recomputes the arithmetic written into the study questions, such as "60 ÷ 0.06 = $1,000 million".

Used by tools/check_study.py. Only plain sums are read: + − × ÷ ^ √( ) and percents.
"""
import ast
import re
from math import sqrt

NUM = re.compile(r"[−-]?[$£€¥]?[−-]?\d[\d,]*(?:\.\d+)?%?")
RUN = r"[\d.,$£€¥%×÷−+^√()\s]"


def first_number(text):
    """The first number in a choice, or None if the choice starts with words."""
    m = NUM.match(text.strip())
    if not m:
        return None
    return float(re.sub(r"[$£€¥,%]", "", m[0]).replace("−", "-"))


def value(expr):
    x = re.sub(r"[$£€¥,\s]", "", expr)
    x = re.sub(r"(\d+(?:\.\d+)?)%", r"(\1/100)", x)
    for a, b in (("×", "*"), ("÷", "/"), ("−", "-"), ("^", "**"), ("√", "sqrt")):
        x = x.replace(a, b)
    tree = ast.parse(x, mode="eval")
    ok = (ast.Expression, ast.BinOp, ast.UnaryOp, ast.Constant, ast.Call, ast.Name, ast.Load,
          ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow, ast.USub, ast.UAdd)
    if not all(isinstance(n, ok) for n in ast.walk(tree)):
        raise ValueError(expr)
    return eval(compile(tree, "", "eval"), {"__builtins__": {}, "sqrt": sqrt})


def sums(text):
    """Yields (written sum, stated result, True/False/None) for each equation; None means it couldn't be read."""
    clean = re.sub(r" (million|billion|basis points|bps|years?|times|shares)\b", "", text)
    for part in re.split(r"(?<=[^\d])\. |(?<=\d)\. (?=[A-Z])|, | is | or | and |: |; ", clean):
        bits = part.split(" = ")
        for left, right in zip(bits, bits[1:]):
            m = re.search(RUN + r"+$", left)
            r = NUM.match(right.strip())
            if not m or not r or not re.search(r"[×÷−+^√]", m[0].strip().lstrip("−")):
                if re.search(r"\d", left) and r:
                    yield left, right, None
                continue
            left = m[0].strip()
            shown = r[0]
            places = len(re.sub(r"[^\d.]", "", shown).partition(".")[2])
            unit = 10 ** -places / (100 if "%" in shown else 1)
            try:
                got = value(left)
            except (SyntaxError, ValueError, ZeroDivisionError, TypeError):
                yield left, shown, None
                continue
            yield left, shown, abs(got - value(shown)) <= unit * 0.5001 + 1e-9
