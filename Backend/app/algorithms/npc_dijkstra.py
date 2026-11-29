"""Weighted shortest-path search for Colorizer."""
from heapq import heappop, heappush
from math import inf

WALKABLE = ("NORMAL", "GLASS")
DIRECTIONS = ((0, -1), (1, 0), (0, 1), (-1, 0))


def _can_walk(map_data: dict, x: int, y: int) -> bool:
    return 0 <= x < map_data["width"] and 0 <= y < map_data["height"] and map_data["tiles"][y][x] in WALKABLE


def nearest_route(map_data: dict, start: tuple[int, int], goals: list[tuple[int, int]], terrain_costs: dict[str, int] | None = None):
    """start에서 goals 중 가장 가까운 지점까지의 최단 경로를 다익스트라로 구해 다음 한 칸을 반환한다.
    거리가 동률인 goal이 여럿이면 리스트 앞쪽(= player_order 순서)을 우선한다."""
    terrain_costs = terrain_costs or {}
    if any(type(cost) is not int or cost < 1 for cost in terrain_costs.values()):
        raise ValueError("Terrain costs must be positive integers")
    if not _can_walk(map_data, *start):
        return None, None
    width, height = map_data["width"], map_data["height"]
    distance = [[inf] * width for _ in range(height)]
    previous: dict[tuple[int, int], tuple[int, int]] = {}
    sx, sy = start
    distance[sy][sx] = 0
    queue = [(0, sx, sy)]
    while queue:
        cost, x, y = heappop(queue)
        if cost != distance[y][x]:
            continue
        for dx, dy in DIRECTIONS:
            nx, ny = x + dx, y + dy
            if not _can_walk(map_data, nx, ny):
                continue
            new_cost = cost + terrain_costs.get(map_data["tiles"][ny][nx], 1)
            if new_cost < distance[ny][nx]:
                distance[ny][nx] = new_cost
                previous[nx, ny] = (x, y)
                heappush(queue, (new_cost, nx, ny))

    best_goal, best_cost = None, inf
    for goal in goals:
        gx, gy = goal
        if not _can_walk(map_data, gx, gy):
            continue
        cost = distance[gy][gx]
        if cost < best_cost:
            best_cost, best_goal = cost, goal
    if best_goal is None or best_cost == 0:
        return best_goal, None

    step = best_goal
    while previous[step] != start:
        step = previous[step]
    return best_goal, step


NPC_MOVE_INTERVAL_SECONDS = 2.0

def chase_tick(grid, npc, actors):
    if not grid or not grid[0] or not npc.alive:
        return False
    goals = [tuple(actor.position) for actor in actors if actor is not npc and actor.alive]
    _, step = nearest_route({"width": len(grid[0]), "height": len(grid), "tiles": grid}, tuple(npc.position), goals)
    if step is None:
        return False
    npc.position = step
    return True
