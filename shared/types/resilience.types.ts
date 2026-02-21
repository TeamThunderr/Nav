// ============================================================
// Resilience TypeScript interfaces — shared between client & server
// ============================================================

export interface RiskFactor {
    activityId: string;
    pDisruption: number;      // Probability 0–1
    factors: string[];        // Named disruption sources (weather, traffic, etc.)
}

export interface ResilienceScore {
    score: number;            // 0–100
    breakdown: ScoreComponent[];
}

export interface ScoreComponent {
    activityId: string;
    weight: number;
    pDisruption: number;
    slackMinutes: number;
    contribution: number;     // This activity's contribution to total score
}
