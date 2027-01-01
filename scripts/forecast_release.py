"""Version and calendar window for the active model release."""

RELEASE = "2027-v1"
FORECAST_YEAR = int(RELEASE.split("-")[0])
SOURCE_FIRST_YEAR = 2020
SOURCE_YEARS = range(SOURCE_FIRST_YEAR, FORECAST_YEAR)
HISTORY_YEARS = range(FORECAST_YEAR - 3, FORECAST_YEAR)
