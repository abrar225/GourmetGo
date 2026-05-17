import math


def distance_km(lat1, lng1, lat2, lng2):
    earth_radius_km = 6371.0
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    delta_lat = math.radians(lat2 - lat1)
    delta_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(delta_lng / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return earth_radius_km * c


def _to_float(value):
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _estimate_eta_minutes(*, status, distance_to_restaurant_km, distance_to_customer_km):
    if status == "delivered":
        return 0
    if status == "cancelled":
        return None

    if status == "picked_up":
        if distance_to_customer_km is None:
            return None
        minutes = (distance_to_customer_km / 24.0) * 60 + 3
        return max(2, min(math.ceil(minutes), 180))

    if status == "accepted":
        if distance_to_restaurant_km is not None and distance_to_customer_km is not None:
            minutes = (distance_to_restaurant_km / 20.0) * 60 + (distance_to_customer_km / 24.0) * 60 + 7
            return max(6, min(math.ceil(minutes), 180))
        if distance_to_customer_km is not None:
            minutes = (distance_to_customer_km / 22.0) * 60 + 8
            return max(6, min(math.ceil(minutes), 180))
        return None

    if status == "assigned":
        if distance_to_restaurant_km is not None and distance_to_customer_km is not None:
            minutes = (distance_to_restaurant_km / 18.0) * 60 + (distance_to_customer_km / 22.0) * 60 + 10
            return max(8, min(math.ceil(minutes), 180))
        if distance_to_customer_km is not None:
            minutes = (distance_to_customer_km / 20.0) * 60 + 12
            return max(8, min(math.ceil(minutes), 180))
        return None

    return None


def compute_assignment_tracking_metrics(assignment):
    order = assignment.order
    profile = getattr(assignment.partner, "delivery_profile", None)
    address = getattr(order, "delivery_address", None)

    rider_lat = _to_float(getattr(profile, "latitude", None))
    rider_lng = _to_float(getattr(profile, "longitude", None))
    restaurant_lat = _to_float(getattr(order.restaurant, "latitude", None))
    restaurant_lng = _to_float(getattr(order.restaurant, "longitude", None))
    customer_lat = _to_float(getattr(address, "latitude", None))
    customer_lng = _to_float(getattr(address, "longitude", None))

    distance_to_restaurant_km = None
    if rider_lat is not None and rider_lng is not None and restaurant_lat is not None and restaurant_lng is not None:
        distance_to_restaurant_km = distance_km(rider_lat, rider_lng, restaurant_lat, restaurant_lng)

    distance_to_customer_km = None
    if rider_lat is not None and rider_lng is not None and customer_lat is not None and customer_lng is not None:
        distance_to_customer_km = distance_km(rider_lat, rider_lng, customer_lat, customer_lng)
    elif restaurant_lat is not None and restaurant_lng is not None and customer_lat is not None and customer_lng is not None:
        distance_to_customer_km = distance_km(restaurant_lat, restaurant_lng, customer_lat, customer_lng)

    eta_minutes = _estimate_eta_minutes(
        status=assignment.status,
        distance_to_restaurant_km=distance_to_restaurant_km,
        distance_to_customer_km=distance_to_customer_km,
    )

    return {
        "eta_minutes": eta_minutes,
        "distance_to_restaurant_km": round(distance_to_restaurant_km, 2) if distance_to_restaurant_km is not None else None,
        "distance_to_customer_km": round(distance_to_customer_km, 2) if distance_to_customer_km is not None else None,
        "rider_latitude": rider_lat,
        "rider_longitude": rider_lng,
        "rider_current_location": getattr(profile, "current_location", "") if profile is not None else "",
        "restaurant_latitude": restaurant_lat,
        "restaurant_longitude": restaurant_lng,
        "customer_latitude": customer_lat,
        "customer_longitude": customer_lng,
    }
