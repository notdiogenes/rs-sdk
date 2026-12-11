"""Verify the empty-bank preparation fixture against the shared supply audits."""

from suite import require


def verify_empty_bank(events):
    funding, pickups, purchases, stock = [], {}, {}, {}
    meal_cost = None
    for event in events:
        name = event["name"]
        if name == "merlins-crystal-handoff" and event["step"] == "prepare":
            break
        if name == "quest-coins-earned":
            funding.append({key: event[key] for key in ("target", "carried")})
        elif name == "quest-ground-item-picked":
            pickups[event["id"]] = {"x": event["x"], "z": event["z"]}
        elif name == "merlins-crystal-supply-bought":
            purchases[event["id"]] = event
        elif name in ("food-shop-stock", "bread-shop-stock") and event["source"] == "baker":
            stock[event["itemId"]] = event
        elif name == "food-shop-purchase" and event["source"] == "baker":
            purchases[event["itemId"]] = event
        elif name == "requirement-source-outcome" and event["source"] == "baker" and event.get("goal") == "food":
            meal_cost = event["coinsSpent"]
        elif name == "requirement-source-outcome" and event["source"] == "baker" and event.get("itemId") == 2309:
            purchases[2309] = event
    require(funding and all(row["carried"] >= row["target"] > 0 for row in funding),
            "Missing the in-game funding observation")
    require({1925, 28} <= pickups.keys(), "Missing the bucket or repellent pickup")
    for item, shop in ((1420, "^Flynn$"), (590, "^Arhein$")):
        row = purchases.get(item)
        require(row and row["shop"] == shop and row["stock"] >= 1 and row["quantity"] == 1 and row["coinsSpent"] > 0,
                f"Missing the funded purchase of {item}")
    for item, expected in ((2309, 1), (1891, 3)):
        seen, bought = stock.get(item), purchases.get(item)
        require(seen and seen["rowPresent"] and seen["stock"] >= expected and seen["price"] > 0 and
                bought and bought["before"] == 0 and bought["requested"] == bought["acquired"] == expected and
                bought["coinsSpent"] > 0, f"Missing the stocked Baker's verified purchase of {expected} × {item}")
    require(meal_cost == purchases[1891]["coinsSpent"], "Meal audit cost differs from the Baker charge")
    return {"mealCost": meal_cost, "seededBankSlots": 0, "seededBackpackSlots": 0, "seededEquipmentSlots": 0, "seededCoins": 0,
            "funded": funding, "pickedUp": pickups, "stock": stock, "purchases": purchases}
