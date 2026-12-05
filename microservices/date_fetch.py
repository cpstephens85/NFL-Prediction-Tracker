from datetime import datetime
import zmq
import json

context = zmq.Context()

socket = context.socket(zmq.REP)

socket.bind("tcp://localhost:5561")

end = False
while not end:
    try:
        req = socket.recv_json()
    except json.JSONDecodeError as error:
        res = {
            "success": False,
            "error": f"Malformed JSON input: {error}"
        }
        socket.send_json(res)
        continue
    else:
        if "end" in req:
            end = True
            res = {
                "success": False,
                "error": "program ended."
            }
            socket.send_json(res)
        else:
            try:
                date_string = req["date"]
                input_format = req["input_format"]
                output_format = req["output_format"]

                date_object = datetime.strptime(date_string, input_format)
                new_formatted_date = date_object.strftime(output_format)

                res = {
                    "success": True,
                    "output_date": new_formatted_date
                }

            except (KeyError, ValueError, TypeError) as error:
                # KeyError: catches missing required JSON keys
                # ValueError: catches invalid dates
                # TypeError: catches incorrect parameter types
                res = {
                    "success": False,
                    "error": f"{type(error).__name__}: {error}"
                }
            socket.send_json(res)