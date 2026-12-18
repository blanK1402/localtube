"""Measures the average rate of the channels with data, and saves it in the settings.

Run it from the project folder, after the migrations:

    python -m app.cli.expected_rates

It saves the averages in the ``app_settings`` table. The feed uses them at once (a value is kept
for a few seconds at most), so the API does not need a restart. Channels without data then get
the average divided by NO_DATA_DIVISOR.
"""

from app.core.database import SessionLocal
from app.models.video import VideoFormat
from app.services import app_settings, rate_service


def main() -> None:
    """Measures both averages and saves those that exist."""
    measured: dict[VideoFormat, float] = {}
    db = SessionLocal()
    try:
        for kind in VideoFormat:
            average = rate_service.measured_average_rate(db, kind)
            if average is None:
                print(f"{kind.value}: no channels with data, nothing saved")
            else:
                measured[kind] = average
    finally:
        db.close()

    for kind, average in measured.items():
        app_settings.set_expected_rate(kind, average)
        print(
            f"{kind.value}: {average:.6f}  "
            f"(channels without data: {average / rate_service.NO_DATA_DIVISOR:.6f})"
        )
    if measured:
        print("Saved in the settings table.")
        db = SessionLocal()
        try:
            count = rate_service.refresh_all_rates(db)
        finally:
            db.close()
        print(f"Recalculated the rates of {count} user-channel pairs.")


if __name__ == "__main__":
    main()
