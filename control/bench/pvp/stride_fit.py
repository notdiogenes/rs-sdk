"""Terminal-only calibration of contextual action scores and lookahead."""

from stride_select import BASE, evaluate, replay, save


def factorial():
    pool = {}
    for b in range(3):
        for h in (0, 4, 8, 12, 16, 20, 24):
            w = BASE.copy() + [0] * 16
            w[228] = h / 12
            if b == 1:
                w[59] += 30
            if b == 2:
                w[77] -= 30
            pool[f"p{b}h{h}"] = w
    return pool


if __name__ == "__main__":
    pool = factorial()
    save("factorial", evaluate(pool, 4166200000, 3))
    save("horizon", replay(pool))
