import zmq


def evaluate_predictions(data):
    predictions = data.get("predictions")
    results = data.get("results")

    if not isinstance(predictions, list) or not isinstance(results, list):
        return {
            "success": False,
            "error": "Invalid predictions or results"
        }

    evaluations = []
    correct_count = 0
    incorrect_count = 0

    try:
        results_by_id = {
            game["game_id"]: game["winner"]
            for game in results
        }

        for prediction in predictions:
            game_id = prediction["game_id"]
            predicted_winner = prediction["prediction"]

            actual_winner = results_by_id.get(game_id)

            if actual_winner is None:
                correct = None
                status = "Pending"

            elif actual_winner == "TIE":
                correct = None
                status = "Tie"

            elif predicted_winner == actual_winner:
                correct = True
                status = "Correct"
                correct_count += 1

            else:
                correct = False
                status = "Incorrect"
                incorrect_count += 1

            evaluations.append({
                "game_id": game_id,
                "prediction": predicted_winner,
                "winner": actual_winner,
                "correct": correct,
                "status": status
            })

        total = correct_count + incorrect_count

        percentage = 0

        if total > 0:
            percentage = round(correct_count / total * 100, 2)

        return {
            "success": True,
            "evaluations": evaluations,
            "correct_count": correct_count,
            "incorrect_count": incorrect_count,
            "total": total,
            "percentage": percentage
        }

    except (KeyError, TypeError):
        return {
            "success": False,
            "error": "Invalid game data"
        }


context = zmq.Context()
socket = context.socket(zmq.REP)
socket.bind("tcp://127.0.0.1:5564")

print("Prediction Evaluator listening on port 5564.")

while True:
    data = socket.recv_json()
    response = evaluate_predictions(data)
    socket.send_json(response)