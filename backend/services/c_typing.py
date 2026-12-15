def analyze_typing_behavior(typing_speed: float, hesitation_time: float, copy_paste_count: int = 0) -> bool:
    """Flag anomalous typing patterns (speed, hesitation, bulk paste). Returns True when suspicious."""
    return typing_speed > 150 or hesitation_time > 3 or copy_paste_count > 3
