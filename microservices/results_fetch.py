import zmq
import requests
from datetime import datetime

URL = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard"


def get_results(data):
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
        results = response.json()

        games = []

        for event in results["events"]:
            if not event["status"]["type"]["completed"]:
                continue

            competition = event["competitions"][0]

            home = next(
                team for team in competition["competitors"]
                if team["homeAway"] == "home"
            )

            away = next(
                team for team in competition["competitors"]
                if team["homeAway"] == "away"
            )

            home_team = home["team"]["displayName"]
            away_team = away["team"]["displayName"]

            home_score = int(home["score"])
            away_score = int(away["score"])

            if home_score > away_score:
                winner = home_team
            elif away_score > home_score:
                winner = away_team
            else:
                winner = "TIE"

            games.append({
                "game_id": event["id"],
                "home_team": home_team,
                "away_team": away_team,
                "home_score": home_score,
                "away_score": away_score,
                "winner": winner
            })

        return {
            "success": True,
            "games": games
        }

    except (requests.RequestException, ValueError,
            KeyError, IndexError, StopIteration):
        return {
            "success": False,
            "error": "Unable to retrieve NFL results"
        }


context = zmq.Context()
socket = context.socket(zmq.REP)
socket.bind("tcp://127.0.0.1:5563")

print("NFL Results Fetcher listening on port 5563.")

while True:
    data = socket.recv_json()
    response = get_results(data)
    socket.send_json(response)