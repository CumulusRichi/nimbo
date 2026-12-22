#!/usr/bin/env python3
"""Punto de rocío a 2 m, resolución nativa de 0.25 grados."""
from encoder_common import run

def compute(g, t):
    g.units(dpt2m="K")
    return g.read("dpt2m", t) - 273.15

if __name__ == "__main__":
    run("dewpoint", [401, 553], 0.25, compute, "degC",
        {"height_agl": 2})
