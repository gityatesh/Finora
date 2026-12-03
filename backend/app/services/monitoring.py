"""Model monitoring (feature 12): approval rate and risk mix per model version over time."""
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.models import Assessment, Decision, DecisionStage


def _pct(part: int, whole: int) -> float | None:
    return round(100 * part / whole, 1) if whole else None


def build_model_monitoring(db: Session, date_from: date | None = None, date_to: date | None = None) -> dict:
    q = (select(Assessment.model_name, Assessment.model_version, Assessment.assessment_status,
                Assessment.risk_score, Assessment.risk_category, Assessment.assessed_at,
                Assessment.application_id, Decision.decision_outcome, Decision.is_override)
         .outerjoin(Decision, and_(Decision.application_id == Assessment.application_id,
                                   Decision.decision_stage == DecisionStage.INITIAL))
         .order_by(Assessment.assessed_at))
    if date_from:
        q = q.where(Assessment.assessed_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        q = q.where(Assessment.assessed_at < datetime.combine(date_to + timedelta(days=1), time.min,
                                                              tzinfo=timezone.utc))

    models: dict[tuple, dict] = {}
    for name, version, status, score, category, assessed_at, app_id, outcome, is_override in db.execute(q).all():
        m = models.setdefault((name, version), {
            "model_name": name, "model_version": version, "assessments": 0, "failed": 0, "_scores": [],
            "risk_mix": defaultdict(int), "_decided": set(), "approved": 0, "rejected": 0, "overrides": 0,
            "daily": defaultdict(int), "first_seen": assessed_at, "last_seen": assessed_at})
        m["assessments"] += 1
        m["daily"][assessed_at.date().isoformat()] += 1
        m["last_seen"] = assessed_at
        if status != "COMPLETED":
            m["failed"] += 1
            continue
        if score is not None:
            m["_scores"].append(float(score))
        if category:
            m["risk_mix"][category] += 1
        if outcome and app_id not in m["_decided"]:          # count each decided application once
            m["_decided"].add(app_id)
            m["approved"] += outcome == "APPROVED"
            m["rejected"] += outcome == "REJECTED"
            m["overrides"] += bool(is_override)

    result = []
    for m in models.values():
        decided = len(m["_decided"])
        scores = m["_scores"]
        result.append({
            "model_name": m["model_name"], "model_version": m["model_version"],
            "assessments": m["assessments"], "failed": m["failed"],
            "failure_rate_pct": _pct(m["failed"], m["assessments"]),
            "avg_risk_score": round(sum(scores) / len(scores), 4) if scores else None,
            "risk_mix": dict(m["risk_mix"]),
            "decided": decided, "approved": m["approved"], "rejected": m["rejected"],
            "approval_rate_pct": _pct(m["approved"], decided),
            "override_rate_pct": _pct(m["overrides"], decided),
            "first_seen": m["first_seen"].isoformat(), "last_seen": m["last_seen"].isoformat(),
            "daily_assessments": [{"date": d, "count": c} for d, c in sorted(m["daily"].items())],
        })
    result.sort(key=lambda r: (r["model_name"], r["model_version"]))
    return {"models": result}