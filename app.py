from flask import Flask, render_template, request, jsonify, session
import zmq
import sqlite3
import os

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY") or os.urandom(32)

context = zmq.Context()

LOGIN_SERVICE = "tcp://127.0.0.1:5555"
DATE_SERVICE = "tcp://localhost:5561"
PROGRESS_SERVICE = "tcp://localhost:5353"
SCHEDULE_SERVICE = "tcp://localhost:5562"
RESULTS_SERVICE = "tcp://localhost:5563"
EVALUATOR_SERVICE = "tcp://localhost:5564"

DATABASE = "predictions.db"

def send_request(address, data):
    socket = context.socket(zmq.REQ)
    socket.setsockopt(zmq.RCVTIMEO, 10000)
    socket.setsockopt(zmq.SNDTIMEO, 10000)
    socket.setsockopt(zmq.LINGER, 0)
    socket.connect(address)

    try:
        socket.send_json(data)
        response = socket.recv_json()
        return response

    except zmq.ZMQError:
        return {"success": False, "error": "Microservice unavailable"}

    finally:
        socket.close()

def initialize_database():
    with sqlite3.connect(DATABASE) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS predictions (
                username TEXT NOT NULL,
                season INTEGER NOT NULL,
                week INTEGER NOT NULL,
                game_id TEXT NOT NULL,
                prediction TEXT NOT NULL,
                PRIMARY KEY (username, season, week, game_id)
            )
        """)

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json()

    response = send_request(LOGIN_SERVICE, {
        "action": "register",
        "username": data.get("username"),
        "password": data.get("password")
    })

    return jsonify(response), response.get("status", 503)

@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json()

    response = send_request(LOGIN_SERVICE, {
        "action": "login",
        "username": data.get("username"),
        "password": data.get("password")
    })

    if response.get("success"):
        session["username"] = response["username"]

    return jsonify(response), response.get("status", 503)

@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"success": True})

@app.route("/api/session")
def check_session():
    return jsonify({
        "logged_in": "username" in session,
        "username": session.get("username")
    })

@app.route("/api/schedule")
def get_schedule():
    season = request.args.get("season", type=int)
    week = request.args.get("week", type=int)

    response = send_request(SCHEDULE_SERVICE, {
        "season": season,
        "week": week
    })

    if not response.get("success"):
        return jsonify(response), 400

    for game in response["games"]:
        formatted_date = send_request(DATE_SERVICE, {
            "date": game["date"],
            "input_format": "%Y-%m-%dT%H:%MZ",
            "output_format": "%A, %B %d at %I:%M %p UTC"
        })

        if formatted_date.get("success"):
            game["formatted_date"] = formatted_date["output_date"]
        else:
            game["formatted_date"] = game["date"]

    return jsonify(response)

@app.route("/api/predictions", methods=["POST"])
def save_predictions():
    if "username" not in session:
        return jsonify({
            "success": False,
            "error": "Please log in first"
        }), 401

    data = request.get_json()
    username = session["username"]
    season = data["season"]
    week = data["week"]

    with sqlite3.connect(DATABASE) as conn:
        for prediction in data["predictions"]:
            conn.execute("""
                INSERT OR REPLACE INTO predictions
                (username, season, week, game_id, prediction)
                VALUES (?, ?, ?, ?, ?)
            """, (
                username,
                season,
                week,
                prediction["game_id"],
                prediction["prediction"]
            ))

    return jsonify({
        "success": True,
        "message": "Predictions saved successfully"
    })

@app.route("/api/predictions", methods=["GET"])
def get_predictions():
    if "username" not in session:
        return jsonify({
            "success": False,
            "error": "Please log in first"
        }), 401

    username = session["username"]
    season = request.args.get("season", type=int)
    week = request.args.get("week", type=int)

    with sqlite3.connect(DATABASE) as conn:
        conn.row_factory = sqlite3.Row

        rows = conn.execute("""
            SELECT game_id, prediction
            FROM predictions
            WHERE username = ? AND season = ? AND week = ?
        """, (username, season, week)).fetchall()

    return jsonify({
        "success": True,
        "predictions": [dict(row) for row in rows]
    })

@app.route("/api/results")
def get_results():
    season = request.args.get("season", type=int)
    week = request.args.get("week", type=int)

    response = send_request(RESULTS_SERVICE, {
        "season": season,
        "week": week
    })

    return jsonify(response)

@app.route("/api/evaluate")
def evaluate_predictions():
    if "username" not in session:
        return jsonify({
            "success": False,
            "error": "Please log in first"
        }), 401

    username = session["username"]
    season = request.args.get("season", type=int)
    week = request.args.get("week", type=int)

    with sqlite3.connect(DATABASE) as conn:
        conn.row_factory = sqlite3.Row

        rows = conn.execute("""
            SELECT game_id, prediction
            FROM predictions
            WHERE username = ? AND season = ? AND week = ?
        """, (username, season, week)).fetchall()

    predictions = [dict(row) for row in rows]

    results = send_request(RESULTS_SERVICE, {
        "season": season,
        "week": week
    })

    if not results.get("success"):
        return jsonify(results), 400

    response = send_request(EVALUATOR_SERVICE, {
        "predictions": predictions,
        "results": results["games"]
    })

    return jsonify(response)

@app.route("/api/progress")
def get_progress():
    if "username" not in session:
        return jsonify({
            "success": False,
            "error": "Please log in first"
        }), 401

    username = session["username"]
    season = request.args.get("season", type=int)

    with sqlite3.connect(DATABASE) as conn:
        conn.row_factory = sqlite3.Row

        rows = conn.execute("""
            SELECT week, game_id, prediction
            FROM predictions
            WHERE username = ? AND season = ?
        """, (username, season)).fetchall()

    predictions = [dict(row) for row in rows]
    weeks = sorted(set(p["week"] for p in predictions))

    check_data = []

    for week in weeks:
        weekly_predictions = [
            p for p in predictions if p["week"] == week
        ]

        results = send_request(RESULTS_SERVICE, {
            "season": season,
            "week": week
        })

        if not results.get("success"):
            return jsonify(results), 400

        evaluation = send_request(EVALUATOR_SERVICE, {
            "predictions": weekly_predictions,
            "results": results["games"]
        })

        if not evaluation.get("success"):
            return jsonify(evaluation), 400

        for game in evaluation["evaluations"]:
            if isinstance(game["correct"], bool):
                check_data.append({
                    "correct": game["correct"]
                })

    if not check_data:
        return jsonify({
            "valid": True,
            "count": 0,
            "percentage": 0,
            "total": 0,
            "error_msg": None
        })

    response = send_request(PROGRESS_SERVICE, {
        "check_data": check_data,
        "check_name": "correct",
        "check_value": True
    })

    response["total"] = len(check_data)

    return jsonify(response)

if __name__ == "__main__":
    initialize_database()
    app.run(host="127.0.0.1", port=5000)