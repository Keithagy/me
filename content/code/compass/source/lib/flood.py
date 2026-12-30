# Everything that can be reached from here without crossing a wall.
def flood(grid, x, y):
    seen, todo = set(), [(x, y)]
    while todo:
        p = todo.pop()
        if p in seen or grid.get(p) != ".":
            continue
        seen.add(p)
        px, py = p
        todo += [(px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)]
    return seen
