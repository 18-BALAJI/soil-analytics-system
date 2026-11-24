from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from backend.app.schemas.soil_record import SoilRecordCreate, SoilRecordResponse


def valid_record(**updates):
    values = {
        "sample_code": " sample-001 ",
        "nitrogen": 10,
        "phosphorus": 20,
        "potassium": 30,
        "ph": 6.5,
        "organic_matter": 2.5,
        "moisture": 35,
    }
    values.update(updates)
    return values


def test_sample_code_is_trimmed_and_normalized():
    record = SoilRecordCreate(**valid_record())
    assert record.sample_code == "SAMPLE-001"


@pytest.mark.parametrize(
    "field,value",
    [
        ("nitrogen", 2001),
        ("phosphorus", 2001),
        ("potassium", 2001),
        ("organic_matter", 100.1),
    ],
)
def test_plausibility_upper_bounds(field, value):
    with pytest.raises(ValidationError):
        SoilRecordCreate(**valid_record(**{field: value}))


def test_unusual_values_return_warnings_not_error():
    response = SoilRecordResponse(
        id=1,
        sample_code="SOIL-001",
        nitrogen=10,
        phosphorus=600,
        potassium=30,
        ph=6.5,
        organic_matter=0,
        moisture=35,
        created_at=datetime.now(timezone.utc),
    )
    assert len(response.warnings) == 2
