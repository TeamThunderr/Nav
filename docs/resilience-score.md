# TRAVAULT — Resilience Score

## Formula

```
R = Σ [ w_i × (1 - P_disruption_i) × slack_i_norm ] / N
```

| Variable | Description | Range |
|---|---|---|
| `w_i` | Importance weight of activity `i` | 0–1 |
| `P_disruption_i` | Disruption probability from `riskAgent` | 0–1 |
| `slack_i_norm` | Normalised buffer time after activity `i` | 0–1 |
| `N` | Total activities in scoring window | integer |
| `R` | Final resilience score | 0–100 (×100 scaling) |

## Worked Example

Itinerary with 3 activities:

| Activity | w | P_disruption | slack (min) | slack_norm |
|---|---|---|---|---|
| Airport Pickup | 0.9 | 0.2 | 30 | 1.0 (max) |
| Hotel Check-in | 0.8 | 0.1 | 20 | 0.67 |
| Beach Lunch | 0.6 | 0.3 | 10 | 0.33 |

```
R = [ (0.9 × 0.8 × 1.0) + (0.8 × 0.9 × 0.67) + (0.6 × 0.7 × 0.33) ] / 3
  = [ 0.72 + 0.48 + 0.14 ] / 3
  = 1.34 / 3
  = 0.447
  → Score = 45 / 100
```

## Rules
- `slack_norm` is normalised to the maximum slack in the window (prevents bias toward large values)
- `R` is always 0 when all activities have `P_disruption = 1.0`
- Hard constraint violations **invalidate** the proposed reorder — score is not computed
- Soft constraint violations **reduce** the individual activity's `w_i` by a penalty factor

## Implementation
See `server/utils/scoring.js` for the canonical implementation.
