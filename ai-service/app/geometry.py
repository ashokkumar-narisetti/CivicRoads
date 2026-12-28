from decimal import Decimal
from .schemas import Box, Geometry


def geometry(index: int, coords: list[float], confidence: float, width: int, height: int) -> Geometry:
    if min(width, height) <= 0:
        raise ValueError("Invalid image dimensions")
    x1, y1, x2, y2 = coords
    box = Box(x1=x1, y1=y1, x2=x2, y2=y2)
    dx, dy = x2-x1, y2-y1
    # Subtract decimal endpoints before comparing coverage at exact rule boundaries.
    left, top, right, bottom = (Decimal(str(v)) for v in coords)
    percentage = float((right-left) * (bottom-top) * 100)
    return Geometry(id=index, confidence=confidence, boundingBox=box,
                    widthPx=dx*width, heightPx=dy*height, areaPx=dx*width*dy*height,
                    relativeAreaPercentage=percentage)


def union_percentage(boxes: list[Box]) -> float:
    """Sweep normalized x edges and merge intersecting y intervals in each strip."""
    edges = sorted({x for b in boxes for x in (b.x1, b.x2)})
    area = 0.0
    for left, right in zip(edges, edges[1:]):
        intervals = sorted((b.y1, b.y2) for b in boxes if b.x1 < right and b.x2 > left)
        bottom = 0.0
        for top, end in intervals:
            area += (right-left) * max(0, end-max(top, bottom))
            bottom = max(bottom, end)
    return min(100.0, area*100)
