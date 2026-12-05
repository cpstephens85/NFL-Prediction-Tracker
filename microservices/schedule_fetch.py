import zmq
import requests
from datetime import datetime

URL = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard"


def get_schedule(data):
    season = data.get("season")
    week = data.get("week")

    if (
        type(season) is not int
        or season < 2002
        or season > datetime.now().year
        or type(week) is not int
        or not 1 <= week <= (18 if season >= 2021 else 17)
    ):
        return {
            "success": False,
            "error": "Invalid season or week"
        }

    try:
        response = requests.get(URL, params={
            "dates": season,
            "seasontype": 2,
            "week": week
        }, timeout=5)

        response.raise_for_status()
        schedule = response.json()

        games = []

        for event in schedule["events"]:
            competition = event["competitions"][0]

            home = next(
                team for team in competition["competitors"]
                if team["homeAway"] == "home"
            )

            away = next(
                team for team in competition["competitors"]
                if team["homeAway"] == "away"
            )

            games.append({
                "game_id": event["id"],
                "home_team": home["team"]["displayName"],
                "away_team": away["team"]["displayName"],
                "date": event["date"]
            })

        return {
            "success": True,
            "games": games
        }

    except (requests.RequestException, ValueError,
            KeyError, IndexError, StopIteration):
        return {
            "success": False,
            "error": "Unable to retrieve NFL schedule"
        }


context = zmq.Context()
socket = context.socket(zmq.REP)
socket.bind("tcp://127.0.0.1:5562")

print("NFL Schedule Fetcher listening on port 5562.")

while True:
    data = socket.recv_json()
    response = get_schedule(data)
    socket.send_json(response)