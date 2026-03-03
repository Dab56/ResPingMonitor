from flask import Flask, render_template, request, jsonify
from ping_monitor import PingMonitor
import os
import csv
import datetime

app = Flask(__name__)

# Directory for logs
LOG_DIR = os.path.join(os.getcwd(), "logs")
if not os.path.exists(LOG_DIR):
    os.makedirs(LOG_DIR, exist_ok=True)

# Global monitors dictionary: { ip: PingMonitor }
active_monitors = {}
latest_latencies = {}

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/start", methods=["POST"])
def start_monitor():
    global active_monitors, latest_latencies
    data = request.json
    ip = data.get("ip")
    
    if not ip:
        return jsonify({"error": "IP address is required"}), 400

    if ip in active_monitors:
        return jsonify({"status": "already_running", "ip": ip})

    # Create a unique log file name based on IP and start time
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    log_filename = f"ping_{ip.replace('.', '_')}_{timestamp}.csv"
    log_path = os.path.join(LOG_DIR, log_filename)
    
    def set_latency(lat):
        latest_latencies[ip] = lat

    monitor = PingMonitor(ip, log_path, latency_callback=set_latency)
    monitor.start()
    active_monitors[ip] = monitor

    return jsonify({"status": "started", "file": log_filename, "ip": ip})

@app.route("/api/stop", methods=["POST"])
def stop_monitor():
    global active_monitors, latest_latencies
    data = request.json
    ip = data.get("ip")
    
    if not ip:
        return jsonify({"error": "IP address is required"}), 400

    if ip in active_monitors:
        active_monitors[ip].stop()
        del active_monitors[ip]
        if ip in latest_latencies:
            del latest_latencies[ip]
        return jsonify({"status": "stopped", "ip": ip})
    
    return jsonify({"error": "No active monitor for this IP"}), 400

@app.route("/api/logs", methods=["GET"])
def list_logs():
    files = [f for f in os.listdir(LOG_DIR) if f.endswith(".csv")]
    return jsonify({"logs": sorted(files, reverse=True)})

@app.route("/api/history", methods=["GET"])
def get_history():
    filename = request.args.get("file")
    if not filename:
        return jsonify({"error": "Filename is required"}), 400
    
    file_path = os.path.join(LOG_DIR, filename)
    if not os.path.exists(file_path):
        return jsonify({"error": "File not found"}), 404

    data = []
    with open(file_path, "r") as f:
        reader = csv.DictReader(f)
        for row in reader:
            data.append({
                "timestamp": row["timestamp"],
                "min": float(row["min"]),
                "max": float(row["max"]),
                "median": float(row["median"]),
                "errors": int(row.get("errors", 0))
            })
    
    return jsonify({"data": data})

@app.route("/api/status", methods=["GET"])
def get_status():
    global active_monitors, latest_latencies
    ip = request.args.get("ip")
    if ip:
        return jsonify({
            "active": ip in active_monitors,
            "ip": ip,
            "latest_latency": latest_latencies.get(ip)
        })
    
    return jsonify({
        "active_ips": list(active_monitors.keys())
    })

if __name__ == "__main__":
    app.run(debug=True, port=5000)
